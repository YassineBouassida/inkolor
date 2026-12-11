import { describe, expect, it } from "vitest";
import {
  catalogRows,
  configuratorRows,
  portfolioRows,
  readSeed,
  shopRows,
  type CatalogSeed,
  type ConfiguratorSeed,
  type PortfolioSeed,
  type ShopSeed,
} from "./seed-data";

const catalog = readSeed<CatalogSeed>("products.json");
const configurator = readSeed<ConfiguratorSeed>("configurator.json");
const portfolio = readSeed<PortfolioSeed>("portfolio.json");

describe("catalogRows", () => {
  it("keeps every product with its full definition, in seed order", () => {
    const { products, settings } = catalogRows(catalog);
    expect(products).toHaveLength(catalog.products.length);
    products.forEach((row, index) => {
      expect(row.schema).toEqual(catalog.products[index]);
      expect(row.sortOrder).toBe(index);
    });
    expect(settings.owned.map((s) => s.key)).toEqual([
      "catalog.version",
      "catalog.categories",
      "catalog.optionSets",
      "catalog.commonFields",
    ]);
  });

  it("rejects a product the form engine couldn't render", () => {
    const [first] = catalog.products;
    const broken = { ...first, fields: [{ key: "x", type: "colour-picker", label: { fr: "X" } }] };
    expect(() => catalogRows({ ...catalog, products: [broken] })).toThrow(/cartes-de-visite/);
    const unknownSet = {
      ...first,
      fields: [{ key: "x", type: "select", label: { fr: "X" }, optionsFrom: "nope" }],
    };
    expect(() => catalogRows({ ...catalog, products: [unknownSet] })).toThrow(
      /unknown option set "nope"/,
    );
  });

  it("rejects a duplicate slug or an unknown category", () => {
    const [first] = catalog.products;
    expect(() => catalogRows({ ...catalog, products: [first, first] })).toThrow(/Duplicate/);
    expect(() => catalogRows({ ...catalog, products: [{ ...first, category: "nope" }] })).toThrow(
      /unknown category/,
    );
  });
});

describe("configuratorRows", () => {
  const rows = configuratorRows(configurator);

  it("imports the box models, their sizes and the floor display", () => {
    expect(rows.models.map((m) => [m.id, m.type])).toEqual([
      ...configurator.boxModels.map((m) => [m.id, "box"]),
      [configurator.floorDisplay.id, "display"],
    ]);
    const sizeCount = configurator.boxModels.reduce((n, m) => n + m.sizes.length, 0);
    expect(rows.sizes).toHaveLength(sizeCount);
    for (const model of rows.models) {
      expect(model.options).not.toHaveProperty("id");
      expect(model.options).not.toHaveProperty("name");
      expect(model.options).not.toHaveProperty("sizes");
    }
  });

  it("never sets a price: sizes start as 'Sur devis'", () => {
    for (const size of rows.sizes) {
      expect(size.priceBrownMillimes).toBeUndefined();
      expect(size.priceWhiteMillimes).toBeUndefined();
    }
  });

  it("stores the VAT rate as a global setting in hundredths of a percent", () => {
    expect(rows.settings.defaults).toEqual([
      { key: "vatRateBasisPoints", value: Math.round(configurator.settings.vatRate * 10000) },
    ]);
    expect(rows.configSettings.defaults.map((s) => s.key)).not.toContain("vatRate");
  });

  it("rejects an unknown activity", () => {
    const [model] = configurator.boxModels;
    const broken = {
      ...configurator,
      boxModels: [{ ...model, sizes: [{ ...model.sizes[0], activities: ["nope"] }] }],
    };
    expect(() => configuratorRows(broken)).toThrow(/unknown activity/);
  });
});

describe("portfolioRows", () => {
  it("imports every item with French alt text", () => {
    const { items } = portfolioRows(portfolio);
    expect(items).toHaveLength(portfolio.items.length);
    for (const item of items) expect(item.alt.fr.trim()).not.toBe("");
  });

  it("rejects an unknown category", () => {
    const [item] = portfolio.items;
    expect(() => portfolioRows({ ...portfolio, items: [{ ...item, category: "nope" }] })).toThrow(
      /unknown category/,
    );
  });
});

describe("shopRows", () => {
  const shop = readSeed<ShopSeed>("shop.json");

  it("fills in the shop's contact details only when missing", () => {
    const { settings } = shopRows(shop);
    expect(settings.owned).toEqual([]);
    expect(settings.defaults).toEqual([{ key: "shop.contact", value: shop.contact }]);
  });

  it("requires E.164 phone numbers", () => {
    const local = { contact: { ...shop.contact, phones: ["22 500 930"] } };
    expect(() => shopRows(local)).toThrow(/E\.164/);
  });
});

describe("Arabic", () => {
  it("exists for every category and product name", () => {
    for (const item of [...catalog.categories, ...catalog.products]) {
      expect(item.name.ar?.trim(), item.name.fr).toBeTruthy();
    }
  });

  it("exists for every form text: labels, options, hints, presets, rule messages", () => {
    const missing: string[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== "object") return;
      const record = node as Record<string, unknown>;
      const keys = Object.keys(record);
      if (typeof record.fr === "string" && keys.every((key) => ["fr", "ar", "en"].includes(key))) {
        if (typeof record.ar !== "string" || !record.ar.trim()) missing.push(record.fr);
        return;
      }
      Object.values(record).forEach(walk);
    };
    walk([catalog.optionSets, catalog.commonFields, catalog.products]);
    expect(missing).toEqual([]);
  });
});
