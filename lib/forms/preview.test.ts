import { describe, expect, it } from "vitest";
import { readSeed } from "@/db/seed-data";
import { catalogSchema, productSchema, type Product } from "./definition";
import { defaultValues, type FormValues } from "./engine";
import { previewModel, ratioMatches } from "./preview";

const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
  "products.json",
);
const catalog = catalogSchema.parse(seed);
const products: Product[] = seed.products.map((product) => productSchema.parse(product));
const bySlug = (slug: string) => products.find((product) => product.slug === slug)!;
const model = (slug: string, changes: FormValues = {}) => {
  const product = bySlug(slug);
  return previewModel(product, { ...defaultValues(product, catalog), ...changes });
};

describe("previewModel", () => {
  it("draws every product that has a preview, from its defaults", () => {
    for (const product of products) {
      const result = previewModel(product, defaultValues(product, catalog));
      if (product.preview) expect(result, product.slug).not.toBeNull();
      else expect(result, product.slug).toBeNull();
    }
  });

  it("uses the size, the orientation and the artwork rules", () => {
    expect(model("cartes-de-visite")).toMatchObject({
      shape: "sheet",
      widthMm: 85,
      heightMm: 55,
      bleedMm: 2,
      safeMm: 3,
      sides: 2,
      cornerRadiusMm: 0,
    });
    expect(model("cartes-de-visite", { orientation: "portrait" })).toMatchObject({
      widthMm: 55,
      heightMm: 85,
    });
    expect(model("cartes-de-visite", { sides: "recto" })?.sides).toBe(1);
    expect(model("cartes-de-visite", { finishes: ["coins-arrondis"] })?.cornerRadiusMm).toBe(4);
  });

  it("converts dimensions in cm to mm", () => {
    expect(model("baches-banderoles")).toMatchObject({
      shape: "banner",
      widthMm: 3000,
      heightMm: 1000,
      unit: "cm",
      eyelets: true,
    });
    expect(model("baches-banderoles", { finishing: ["ourlets"] })?.eyelets).toBe(false);
  });

  it("follows the sticker shape, with a diameter for round ones", () => {
    expect(model("stickers-etiquettes", { shape: "rond", diameter: 40 })).toMatchObject({
      shape: "round",
      widthMm: 40,
      heightMm: 40,
    });
    expect(model("stickers-etiquettes", { shape: "rectangle" })).toMatchObject({
      shape: "sheet",
      widthMm: 60,
      heightMm: 40,
    });
    expect(model("stickers-etiquettes", { shape: "forme" })).toMatchObject({
      shape: "die-cut",
      cutLine: true,
    });
  });

  it("reads panels, binding, wrap depth and the roll-up foot", () => {
    expect(model("depliants", { fold: "croise" })?.panels).toBe(4);
    expect(model("brochures-catalogues", { binding: "spirale" })?.binding).toBe("spirale");
    expect(model("toiles-canvas", { frame: "4cm" })?.wrapMm).toBe(40);
    expect(model("roll-up")).toMatchObject({ shape: "rollup", bottomZoneMm: 100 });
  });

  it("draws nothing without a size", () => {
    expect(model("baches-banderoles", { dimensions: undefined })).toBeNull();
  });
});

describe("ratioMatches", () => {
  const card = model("cartes-de-visite")!;

  it("expects the file at the trim size plus bleed", () => {
    // 89 × 59 mm with bleed, e.g. 1051 × 697 px at 300 dpi.
    expect(ratioMatches(card, 1051, 697)).toBe(true);
    expect(ratioMatches(card, 1000, 1000)).toBe(false);
    expect(ratioMatches(card, 697, 1051)).toBe(false);
  });
});
