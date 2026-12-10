import { describe, expect, it } from "vitest";
import { readSeed, type CatalogSeed } from "@/db/seed-data";
import { categoryPages, fileRules } from "./category-pages";

const catalog = readSeed<CatalogSeed>("products.json");
const productsOf = (categories: readonly string[]) =>
  catalog.products.filter((product) => categories.includes(product.category));

describe("categoryPages", () => {
  it("only points at categories and products that exist in the seed", () => {
    const categories = new Set(catalog.categories.map((category) => category.slug));
    for (const page of Object.values(categoryPages)) {
      for (const category of page.productCategories) expect(categories).toContain(category);
      expect(productsOf(page.productCategories).length).toBeGreaterThan(0);
      if (page.optionCards) {
        const product = catalog.products.find((p) => p.slug === page.optionCards.product);
        const fields = (product?.fields ?? []) as { key: string }[];
        expect(fields.map((field) => field.key)).toContain(page.optionCards.field);
      }
    }
  });
});

describe("fileRules", () => {
  it("lists each product's bleed, safe zone and resolution from the seed", () => {
    const { rules, accept, optional } = fileRules(productsOf(["etiquettes"]));
    expect(rules).toEqual([
      {
        name: expect.objectContaining({ fr: "Stickers & étiquettes" }),
        bleedMm: 2,
        safeMm: 2,
        minDpi: 300,
        cutLine: true,
        template: false,
        scale: null,
      },
    ]);
    expect(accept).toEqual(["PDF", "AI", "EPS", "JPG", "PNG", "TIFF"]);
    expect(optional).toBe(false);
  });

  it("keeps large-format scale and the packaging's optional file", () => {
    const large = fileRules(productsOf(["grand-format"]));
    expect(large.rules.find((rule) => rule.name.fr.startsWith("Bâches"))?.scale).toBe("1:10");

    const packaging = fileRules(productsOf(["packaging"]));
    expect(packaging.rules).toEqual([]);
    expect(packaging.optional).toBe(true);
    expect(packaging.accept).toEqual(["PDF", "AI", "EPS"]);
  });
});
