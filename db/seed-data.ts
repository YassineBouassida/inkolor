import { readFileSync } from "node:fs";
import * as z from "zod";
import { catalogSchema, productSchema } from "../lib/forms/definition.ts";
import { checkProduct } from "../lib/forms/engine.ts";
import { e164, type ShopContact } from "../lib/shop.ts";
import type {
  configModels,
  configSettings,
  configSizes,
  Localized,
  portfolioItems,
  ProductDefinition,
  products,
  settings,
} from "./schema.ts";

// Turns seed/*.json into table rows. Pure functions so the seed files can be checked without a database.

export function readSeed<T>(
  name: "products.json" | "configurator.json" | "portfolio.json" | "shop.json",
): T {
  return JSON.parse(readFileSync(new URL(`../seed/${name}`, import.meta.url), "utf8")) as T;
}

export type CatalogSeed = {
  version: number;
  categories: { slug: string; name: Localized }[];
  optionSets: Record<string, unknown>;
  commonFields: unknown[];
  products: ProductDefinition[];
};

type SizeSeed = {
  L: number;
  W: number;
  H: number;
  activities: string[];
  hint?: Localized;
  white: boolean;
};

export type ConfiguratorSeed = {
  version: number;
  activities: { id: string; label: Localized }[];
  boxModels: ({ id: string; name: Localized; sizes: SizeSeed[] } & Record<string, unknown>)[];
  printTypes: unknown[];
  floorDisplay: { id: string; name: Localized } & Record<string, unknown>;
  settings: { vatRate: number } & Record<string, unknown>;
};

export type PortfolioSeed = {
  categories: { slug: string; label: Localized }[];
  items: {
    file: string;
    category: string;
    title: Localized;
    caption?: Localized;
    alt: Localized;
    client: string | null;
    clientApproved: boolean;
    featured: boolean;
    width: number;
    height: number;
  }[];
};

export type ShopSeed = { contact: ShopContact };

type SettingRow = typeof settings.$inferInsert;
type ConfigSettingRow = typeof configSettings.$inferInsert;

// Two kinds of setting: the ones the seed owns (overwritten on every run) and the ones the shop
// edits in the admin (inserted once, never overwritten).
export type SeedSettings<Row> = { owned: Row[]; defaults: Row[] };

function assertUnique(values: string[], what: string) {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) throw new Error(`Duplicate ${what} in seed: ${value}`);
    seen.add(value);
  }
}

export function catalogRows(catalog: CatalogSeed) {
  assertUnique(
    catalog.products.map((p) => p.slug),
    "product slug",
  );
  const categories = new Set(catalog.categories.map((c) => c.slug));
  const rows = catalog.products.map((product, index): typeof products.$inferInsert => {
    if (!categories.has(product.category)) {
      throw new Error(`Product ${product.slug} has unknown category ${product.category}`);
    }
    return {
      slug: product.slug,
      category: product.category,
      kind: product.kind,
      sortOrder: index,
      schema: product,
    };
  });

  // Same checks as the form engine: a mistake in the JSON stops the seed, not a customer's form.
  const formCatalog = catalogSchema.safeParse(catalog);
  if (!formCatalog.success) {
    throw new Error(`seed/products.json catalogue:\n${z.prettifyError(formCatalog.error)}`);
  }
  const problems = catalog.products.flatMap((product) => {
    const parsed = productSchema.safeParse(product);
    if (!parsed.success) return [`${product.slug}:\n${z.prettifyError(parsed.error)}`];
    return checkProduct(parsed.data, formCatalog.data).map(
      (problem) => `${product.slug}: ${problem}`,
    );
  });
  if (problems.length) throw new Error(`seed/products.json:\n${problems.join("\n")}`);

  const settingRows: SeedSettings<SettingRow> = {
    owned: [
      { key: "catalog.version", value: catalog.version },
      { key: "catalog.categories", value: catalog.categories },
      { key: "catalog.optionSets", value: catalog.optionSets },
      { key: "catalog.commonFields", value: catalog.commonFields },
    ],
    defaults: [],
  };
  return { products: rows, settings: settingRows };
}

export function configuratorRows(configurator: ConfiguratorSeed) {
  assertUnique(
    [...configurator.boxModels.map((m) => m.id), configurator.floorDisplay.id],
    "configurator model id",
  );
  const activities = new Set(configurator.activities.map((a) => a.id));

  const models: (typeof configModels.$inferInsert)[] = [];
  const sizes: (typeof configSizes.$inferInsert)[] = [];
  configurator.boxModels.forEach(({ id, name, sizes: modelSizes, ...options }, index) => {
    models.push({ id, type: "box", name, sortOrder: index, options });
    assertUnique(
      modelSizes.map((s) => `${id} ${s.L}×${s.W}×${s.H}`),
      "box size",
    );
    modelSizes.forEach((size, sizeIndex) => {
      for (const activity of size.activities) {
        if (!activities.has(activity))
          throw new Error(`Size of ${id} has unknown activity ${activity}`);
      }
      sizes.push({
        modelId: id,
        lengthMm: size.L,
        widthMm: size.W,
        heightMm: size.H,
        activities: size.activities,
        hint: size.hint ?? null,
        whiteAvailable: size.white,
        sortOrder: sizeIndex,
      });
    });
  });
  const { id, name, ...displayOptions } = configurator.floorDisplay;
  models.push({ id, type: "display", name, sortOrder: models.length, options: displayOptions });

  const { vatRate, ...shopSettings } = configurator.settings;
  const configSettingRows: SeedSettings<ConfigSettingRow> = {
    owned: [
      { key: "version", value: configurator.version },
      { key: "activities", value: configurator.activities },
      { key: "printTypes", value: configurator.printTypes },
    ],
    defaults: Object.entries(shopSettings).map(([key, value]) => ({ key, value })),
  };
  const settingRows: SeedSettings<SettingRow> = {
    owned: [],
    // Hundredths of a percent, like percentage prices: 0.19 → 1900.
    defaults: [{ key: "vatRateBasisPoints", value: Math.round(vatRate * 10000) }],
  };
  return { models, sizes, configSettings: configSettingRows, settings: settingRows };
}

export function portfolioRows(portfolio: PortfolioSeed) {
  assertUnique(
    portfolio.items.map((i) => i.file),
    "portfolio file",
  );
  const categories = new Set(portfolio.categories.map((c) => c.slug));
  for (const item of portfolio.items) {
    // A photo in seed/photos, served by /media/portfolio (never from public/).
    if (!/^\/media\/portfolio\/[a-z0-9-]+\.jpg$/.test(item.file)) {
      throw new Error(`Portfolio item ${item.file} must be /media/portfolio/<name>.jpg`);
    }
  }
  const items = portfolio.items.map((item, index): typeof portfolioItems.$inferInsert => {
    if (!categories.has(item.category)) {
      throw new Error(`Portfolio item ${item.file} has unknown category ${item.category}`);
    }
    return {
      file: item.file,
      category: item.category,
      title: item.title,
      caption: item.caption ?? null,
      alt: item.alt,
      client: item.client,
      clientApproved: item.clientApproved,
      featured: item.featured,
      width: item.width,
      height: item.height,
      sortOrder: index,
    };
  });
  const settingRows: SeedSettings<SettingRow> = {
    owned: [{ key: "portfolio.categories", value: portfolio.categories }],
    defaults: [],
  };
  return { items, settings: settingRows };
}

export function shopRows(shop: ShopSeed) {
  const { contact } = shop;
  for (const phone of [...contact.phones, contact.whatsapp]) {
    if (!e164.test(phone)) throw new Error(`Shop phone is not E.164: ${phone}`);
  }
  if (contact.phones.length === 0) throw new Error("The shop needs at least one phone number");
  // The shop edits its details in the admin: only filled in when missing.
  const settingRows: SeedSettings<SettingRow> = {
    owned: [],
    defaults: [{ key: "shop.contact", value: contact }],
  };
  return { settings: settingRows };
}
