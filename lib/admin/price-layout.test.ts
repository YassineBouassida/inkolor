import { describe, expect, it } from "vitest";
import { readSeed } from "@/db/seed-data";
import { catalogSchema, productSchema, type Catalog, type Product } from "@/lib/forms/definition";
import { defaultValues } from "@/lib/forms/engine";
import { price, type PriceRow } from "@/lib/pricing/price";
import {
  checkGridValues,
  checkRow,
  gridCombo,
  priceLayout,
  splitCombo,
  suggestedRows,
  type PriceLayout,
} from "./price-layout";

// The price tables of the real seed products: what the editor lists must be what the pricing
// engine looks up.

const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
  "products.json",
);
const catalog: Catalog = catalogSchema.parse(seed);
const products = seed.products.map((raw) => productSchema.parse(raw));
const product = (slug: string) => products.find((candidate) => candidate.slug === slug)!;
const layout = (slug: string) => priceLayout(product(slug), catalog)!;
const gridLayout = (slug: string) => layout(slug) as Extract<PriceLayout, { mode: "grid" }>;

describe("priceLayout", () => {
  it("reads the grid, its tiers and add-ons from the product", () => {
    const cards = gridLayout("cartes-de-visite");
    expect(cards.columns.map((column) => column.key)).toEqual([
      "format",
      "paper",
      "sides",
      "lamination",
    ]);
    expect(cards.tiers).toEqual([100, 250, 500, 1000, 2000, 5000]);
    expect(cards.addons.map((addon) => addon.option)).toEqual([
      "coins-arrondis",
      "dorure",
      "vernis-selectif",
    ]);
    expect(cards.units).not.toContain("m2");
    expect(cards.express).toBe(true);
  });

  it("gives area products their materials and per-m² units, quote products nothing", () => {
    const banners = layout("baches-banderoles");
    expect(banners.mode).toBe("area");
    if (banners.mode !== "area") return;
    expect(banners.material.choices?.map((choice) => choice.value)).toEqual([
      "bache-510",
      "micro-perforee",
      "mesh",
    ]);
    expect(banners.units).toContain("linear_m");
    expect(layout("adhesifs-vitrophanie").addons).toContainEqual(
      expect.objectContaining({ field: "lamination", option: "oui" }),
    );
    expect(priceLayout(product("covering-vehicule"), catalog)).toBeNull();
  });
});

describe("grid rows", () => {
  it("lists every combination the form can make, hidden fields empty", () => {
    const cards = gridLayout("cartes-de-visite").columns;
    const rows = suggestedRows(cards)!;
    // 3 formats × 2 sides × (2 laminable papers × 4 laminations + 2 other papers).
    expect(rows).toHaveLength(60);
    expect(rows).toContainEqual(["standard", "creation-300", "recto", ""]);
    expect(rows).not.toContainEqual(["standard", "creation-300", "recto", "mat"]);
    expect(rows).not.toContainEqual(["standard", "couche-mat-350", "recto", ""]);
    expect(suggestedRows(gridLayout("stickers-etiquettes").columns)).toHaveLength(600);
    // Pages are a number: the shop adds the rows it prices.
    expect(suggestedRows(gridLayout("brochures-catalogues").columns)).toBeNull();
  });

  it("checks a row the way the form would fill it", () => {
    const brochures = gridLayout("brochures-catalogues").columns;
    const row = ["A4", "piqure", "16", "couche-135", "couche-250", "none"];
    expect(checkGridValues(brochures, row)).toBe(true);
    expect(checkGridValues(brochures, row.with(2, "402"))).toBe(false);
    expect(checkGridValues(brochures, row.with(2, "16.5"))).toBe(false);
    // A hard cover has no cover paper; the others need one.
    expect(checkGridValues(brochures, row.with(1, "couverture-rigide").with(4, ""))).toBe(true);
    expect(checkGridValues(brochures, row.with(1, "couverture-rigide"))).toBe(false);
    expect(checkGridValues(brochures, row.with(4, ""))).toBe(false);
    expect(checkGridValues(brochures, row.with(0, "A7"))).toBe(false);
    const combo = gridCombo(brochures, row);
    expect(combo).toBe(
      "format=A4;binding=piqure;pages=16;paperInside=couche-135;paperCover=couche-250;lamination=none",
    );
    expect(splitCombo(brochures, combo)).toEqual(row);
    expect(splitCombo(brochures, "format=A4")).toBeNull();
    // A size band keeps its "=".
    const stickers = gridLayout("stickers-etiquettes").columns;
    expect(
      splitCombo(stickers, gridCombo(stickers, ["rond", "<=50", "kraft", "mat", "rouleau"])),
    ).toEqual(["rond", "<=50", "kraft", "mat", "rouleau"]);
  });

  it("are the rows the pricing engine looks up", () => {
    const filled = (p: Product, rows: string[][]) => {
      const grid = gridLayout(p.slug);
      return rows.flatMap((values) =>
        grid.tiers.map((quantity): PriceRow => ({
          kind: "grid",
          combo: gridCombo(grid.columns, values),
          quantity,
          unit: "tier",
          amount: 1000,
        })),
      );
    };
    for (const p of products.filter((candidate) => candidate.pricing.mode === "grid")) {
      const rows = suggestedRows(gridLayout(p.slug).columns) ?? [
        ["A4", "piqure", "16", "couche-135", "couche-350", "mat"],
      ];
      const result = price(p, catalog, defaultValues(p, catalog), filled(p, rows), 1900);
      const missing =
        result.kind === "quote" ? result.reasons.filter((reason) => reason.kind === "missing") : [];
      expect(missing, p.slug).toEqual([]);
    }
  });
});

describe("checkRow", () => {
  it("only lets in rows that fit the product", () => {
    const cards = layout("cartes-de-visite");
    const cell: PriceRow = {
      kind: "grid",
      combo: "format=standard;paper=creation-300;sides=recto;lamination=",
      quantity: 500,
      unit: "tier",
      amount: 45_000,
    };
    expect(checkRow(cards, cell)).toBe(true);
    expect(checkRow(cards, { ...cell, quantity: 600 })).toBe(false);
    expect(checkRow(cards, { ...cell, amount: -1 })).toBe(false);
    expect(checkRow(cards, { ...cell, amount: 12.5 })).toBe(false);
    expect(checkRow(cards, { ...cell, unit: "piece" })).toBe(false);
    expect(checkRow(cards, { ...cell, combo: "format=standard" })).toBe(false);

    const addon = { kind: "addon", quantity: 0, amount: 5000 } as const;
    expect(checkRow(cards, { ...addon, combo: "finishes=dorure", unit: "order" })).toBe(true);
    expect(checkRow(cards, { ...addon, combo: "finishes=dorure", unit: "m2" })).toBe(false);
    expect(checkRow(cards, { ...addon, combo: "finishes=autre", unit: "piece" })).toBe(false);
    expect(checkRow(cards, { ...addon, combo: "turnaround=express", unit: "percent" })).toBe(true);
    expect(checkRow(cards, { ...addon, combo: "turnaround=express", unit: "piece" })).toBe(false);

    const banners = layout("baches-banderoles");
    const material = { kind: "area", quantity: 0, unit: "m2", amount: 25_000 } as const;
    expect(checkRow(banners, { ...material, combo: "material=mesh" })).toBe(true);
    expect(checkRow(banners, { ...material, combo: "material=papier" })).toBe(false);
    expect(checkRow(banners, { ...addon, combo: "finishing=oeillets", unit: "linear_m" })).toBe(
      true,
    );
  });
});
