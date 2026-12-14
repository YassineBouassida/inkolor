import { describe, expect, it } from "vitest";
import { readSeed } from "@/db/seed-data";
import { catalogSchema, productSchema, type Catalog, type Product } from "@/lib/forms/definition";
import { defaultValues, type FormValues } from "@/lib/forms/engine";
import { comboOf, price, type PriceRow } from "./price";

// The engine on the real seed products, with fixture price tables: these amounts exist only
// here (the shop enters the real ones in the back office).

const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
  "products.json",
);
const catalog: Catalog = catalogSchema.parse(seed);
const products = new Map(
  seed.products.map((raw) => {
    const product = productSchema.parse(raw);
    return [product.slug, product];
  }),
);
const product = (slug: string) => products.get(slug)!;
const vat = 1900;
const values = (p: Product, change: FormValues = {}) => ({
  ...defaultValues(p, catalog),
  ...change,
});
const grid = (p: Product, v: FormValues, quantity: number, amount: number): PriceRow => ({
  kind: "grid",
  combo: comboOf((p.pricing as { keys: string[] }).keys, v),
  quantity,
  unit: "tier",
  amount,
});
const addon = (combo: string, unit: PriceRow["unit"], amount: number): PriceRow => ({
  kind: "addon",
  combo,
  quantity: 0,
  unit,
  amount,
});

describe("with no prices", () => {
  it("everything is on quote, and says why", () => {
    for (const p of products.values()) {
      const result = price(p, catalog, values(p), [], vat);
      expect(result.kind, p.slug).toBe("quote");
      if (result.kind === "quote") {
        const kinds = result.reasons.map((reason) => reason.kind);
        expect(kinds, p.slug).toContain(p.pricing.mode === "quote" ? "quoteOnly" : "missing");
      }
    }
  });
});

describe("grid", () => {
  const cards = product("cartes-de-visite");
  const base = values(cards);
  const qty = base.quantity as number;

  it("takes the cell of the combination at the chosen tier", () => {
    const result = price(cards, catalog, base, [grid(cards, base, qty, 45_000)], vat);
    expect(result).toMatchObject({
      kind: "price",
      quantity: qty,
      base: 45_000,
      totalHt: 45_000,
      vat: 8_550,
      totalTtc: 53_550,
      unitTtc: Math.round(53_550 / qty),
    });
  });

  it("adds the options' add-ons and the express percentage", () => {
    const chosen = { ...base, finishes: ["coins-arrondis", "dorure"], turnaround: "express" };
    const rows = [
      grid(cards, chosen, qty, 45_000),
      addon("finishes=coins-arrondis", "piece", 20),
      addon("finishes=dorure", "order", 30_000),
      // 25 %, in hundredths of a percent.
      addon("turnaround=express", "percent", 2_500),
    ];
    const result = price(cards, catalog, chosen, rows, vat);
    const addons = 20 * qty + 30_000;
    const express = Math.round(((45_000 + addons) * 2_500) / 10_000);
    expect(result).toMatchObject({ kind: "price", base: 45_000, express });
    expect(result.kind === "price" && result.totalHt).toBe(45_000 + addons + express);
  });

  it("is on quote for a quantity between tiers, a custom size or a missing add-on", () => {
    const rows = [grid(cards, base, qty, 45_000)];
    const reasons = (change: FormValues) => {
      const result = price(cards, catalog, values(cards, change), rows, vat);
      return result.kind === "quote" ? result.reasons.map((reason) => reason.kind) : [];
    };
    expect(reasons({ quantity: qty + 1 })).toEqual(["quantity"]);
    expect(reasons({ format: { preset: "custom", wMm: 90, hMm: 50 } })).toContain("customSize");
    expect(reasons({ finishes: ["vernis-selectif"] })).toEqual(["missing"]);
    expect(reasons({ turnaround: "express" })).toEqual(["missing"]);
  });

  it("leaves hidden fields out of the combination", () => {
    // Lamination shows only on coated paper: with another paper it is empty in the combo.
    const plain = values(cards, { paper: "offset-350", lamination: "mat" });
    expect(comboOf(["paper", "lamination"], plain)).toBe("paper=offset-350;lamination=mat");
    const rows = [grid(cards, { ...plain, lamination: undefined }, qty, 30_000)];
    expect(price(cards, catalog, plain, rows, vat)).toMatchObject({ kind: "price", base: 30_000 });
  });

  it("derives the stickers' size band", () => {
    const stickers = product("stickers-etiquettes");
    const round = values(stickers, { shape: "rond", diameter: 40 });
    const wide = values(stickers, { shape: "rectangle", dimensions: { w: 120, h: 80 } });
    const quantity = round.quantity as number;
    const rows = [
      grid(stickers, { ...round, sizeBand: "<=50" }, quantity, 20_000),
      grid(stickers, { ...wide, sizeBand: "<=200" }, quantity, 60_000),
    ];
    expect(price(stickers, catalog, round, rows, vat)).toMatchObject({ base: 20_000 });
    expect(price(stickers, catalog, wide, rows, vat)).toMatchObject({ base: 60_000 });
  });

  it("follows forcesQuote options", () => {
    const brochures = product("brochures-catalogues");
    const rigid = values(brochures, { binding: "couverture-rigide" });
    const result = price(brochures, catalog, rigid, [grid(brochures, rigid, 100, 1)], vat);
    expect(result.kind === "quote" && result.reasons).toContainEqual({
      kind: "forcesQuote",
      field: "binding",
    });
  });
});

describe("area", () => {
  const banner = product("baches-banderoles");

  it("bills at least the minimum area, per piece, with add-ons by m², metre or piece", () => {
    // 50 × 80 cm = 0.4 m², billed 1 m² (minimum); 2.6 m of edge.
    const chosen = values(banner, {
      dimensions: { w: 50, h: 80 },
      material: "bache-510",
      finishing: ["oeillets", "ourlets"],
      quantity: 2,
    });
    const rows: PriceRow[] = [
      { kind: "area", combo: "material=bache-510", quantity: 0, unit: "m2", amount: 25_000 },
      addon("finishing=ourlets", "linear_m", 1_000),
      addon("finishing=oeillets", "piece", 1_500),
    ];
    const result = price(banner, catalog, chosen, rows, vat);
    expect(result).toMatchObject({ kind: "price", base: 50_000 });
    expect(result.kind === "price" && result.addons).toEqual([
      { combo: "finishing=oeillets", amount: 3_000 },
      { combo: "finishing=ourlets", amount: 5_200 },
    ]);
    expect(result.kind === "price" && result.totalHt).toBe(58_200);
  });

  it("uses the real area above the minimum, and needs the material's price", () => {
    const big = values(banner, {
      dimensions: { w: 300, h: 100 },
      material: "mesh",
      finishing: [],
      quantity: 1,
    });
    const rows: PriceRow[] = [
      { kind: "area", combo: "material=mesh", quantity: 0, unit: "m2", amount: 20_000 },
    ];
    expect(price(banner, catalog, big, rows, vat)).toMatchObject({ base: 60_000 });
    expect(price(banner, catalog, { ...big, material: "bache-510" }, rows, vat)).toMatchObject({
      kind: "quote",
      reasons: [{ kind: "missing", combo: "material=bache-510" }],
    });
  });

  it("prices a toggle add-on when it is on", () => {
    const vinyl = product("adhesifs-vitrophanie");
    const chosen = values(vinyl, {
      dimensions: { w: 100, h: 100 },
      material: "vinyle-blanc",
      lamination: true,
      cut: "rectangle",
      quantity: 1,
    });
    const rows: PriceRow[] = [
      { kind: "area", combo: "material=vinyle-blanc", quantity: 0, unit: "m2", amount: 30_000 },
      addon("lamination=oui", "m2", 8_000),
      // A plain option costs nothing extra only when the shop says so.
      addon("cut=rectangle", "piece", 0),
    ];
    expect(price(vinyl, catalog, chosen, rows, vat)).toMatchObject({
      kind: "price",
      base: 30_000,
      totalHt: 38_000,
    });
  });
});
