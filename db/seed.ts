import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { eq, isNotNull, sql } from "drizzle-orm";
import { db, pool } from "./index.ts";
import {
  configModels,
  configSettings,
  configSizes,
  portfolioItems,
  products,
  settings,
} from "./schema.ts";
import {
  catalogRows,
  configuratorRows,
  portfolioRows,
  shopRows,
  readSeed,
  type CatalogSeed,
  type ConfiguratorSeed,
  type PortfolioSeed,
  type ShopSeed,
  type SeedSettings,
} from "./seed-data.ts";
import { deleteFile, fileSize, writeBytes } from "../lib/storage/local.ts";

// `pnpm db:seed` imports seed/*.json. Safe to run again: it updates what the seed files describe
// and leaves alone what the shop manages in the admin (enabled/archived/approved flags, featured,
// portfolio order, prices, settings), which it only fills in when missing. A product or model
// whose definition changed gets a new version.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const catalog = catalogRows(readSeed<CatalogSeed>("products.json"));
const configurator = configuratorRows(readSeed<ConfiguratorSeed>("configurator.json"));
const portfolio = portfolioRows(readSeed<PortfolioSeed>("portfolio.json"));
const shop = shopRows(readSeed<ShopSeed>("shop.json"));

async function seedSettings(
  tx: Tx,
  table: typeof settings | typeof configSettings,
  rows: SeedSettings<{ key: string; value: unknown }>,
) {
  for (const row of rows.owned) {
    await tx
      .insert(table)
      .values(row)
      .onDuplicateKeyUpdate({ set: { value: row.value } });
  }
  for (const row of rows.defaults) {
    await tx
      .insert(table)
      .values(row)
      .onDuplicateKeyUpdate({ set: { key: sql`${table.key}` } });
  }
}

const counts = {
  products: 0,
  productVersions: 0,
  models: 0,
  modelVersions: 0,
  keptEdits: [] as string[],
};

await db.transaction(async (tx) => {
  const currentProducts = new Map(
    (await tx.select().from(products)).map((product) => [product.slug, product]),
  );
  for (const row of catalog.products) {
    const existing = currentProducts.get(row.slug);
    if (!existing) {
      await tx.insert(products).values(row);
      counts.products++;
      continue;
    }
    const { category, kind, sortOrder, schema } = row;
    // Edited in the back office: the shop's version wins, the seed only reports the difference.
    if (existing.schemaEditedAt) {
      if (!isDeepStrictEqual(existing.schema, row.schema)) counts.keptEdits.push(row.slug);
      await tx
        .update(products)
        .set({ category, kind, sortOrder })
        .where(eq(products.slug, row.slug));
      continue;
    }
    const changed = !isDeepStrictEqual(existing.schema, row.schema);
    if (changed) counts.productVersions++;
    await tx
      .update(products)
      .set({ category, kind, sortOrder, schema, version: existing.version + (changed ? 1 : 0) })
      .where(eq(products.slug, row.slug));
  }

  const currentModels = new Map(
    (await tx.select().from(configModels)).map((model) => [model.id, model]),
  );
  for (const row of configurator.models) {
    const existing = currentModels.get(row.id);
    if (!existing) {
      await tx.insert(configModels).values(row);
      counts.models++;
      continue;
    }
    const { type, name, sortOrder } = row;
    // Options edited in the back office (Configurateur) stay as the shop set them.
    const options = existing.optionsEditedAt ? existing.options : row.options;
    if (existing.optionsEditedAt && !isDeepStrictEqual(existing.options, row.options)) {
      counts.keptEdits.push(`configurator model ${row.id}`);
    }
    const changed = !isDeepStrictEqual(
      { type: existing.type, name: existing.name, options: existing.options },
      { type, name, options },
    );
    if (changed) counts.modelVersions++;
    await tx
      .update(configModels)
      .set({ type, name, sortOrder, options, version: existing.version + (changed ? 1 : 0) })
      .where(eq(configModels.id, row.id));
  }

  // Sizes edited in the back office stay as the shop set them; the others follow the seed.
  const editedSizes = new Set(
    (await tx.select().from(configSizes).where(isNotNull(configSizes.editedAt))).map(
      (size) => `${size.modelId} ${size.lengthMm}×${size.widthMm}×${size.heightMm}`,
    ),
  );
  for (const size of configurator.sizes) {
    const key = `${size.modelId} ${size.lengthMm}×${size.widthMm}×${size.heightMm}`;
    if (editedSizes.has(key)) continue;
    const { activities, hint, whiteAvailable, sortOrder } = size;
    await tx
      .insert(configSizes)
      .values(size)
      .onDuplicateKeyUpdate({ set: { activities, hint, whiteAvailable, sortOrder } });
  }

  // Photos used to be in public/portfolio: rows from then get their new address (once).
  for (const item of portfolio.items) {
    await tx
      .update(portfolioItems)
      .set({ file: item.file })
      .where(eq(portfolioItems.file, item.file.replace("/media/portfolio/", "/portfolio/")));
  }
  const editedItems = new Set(
    (await tx.select().from(portfolioItems))
      .filter((item) => item.textsEditedAt)
      .map((item) => item.file),
  );
  for (const item of portfolio.items) {
    const { category, title, caption, alt, client, width, height } = item;
    // Texts edited in the back office stay; the seed still fixes the image size.
    const set = editedItems.has(item.file)
      ? { width, height }
      : { category, title, caption, alt, client, width, height };
    await tx.insert(portfolioItems).values(item).onDuplicateKeyUpdate({ set });
  }

  await seedSettings(tx, settings, catalog.settings);
  await seedSettings(tx, settings, configurator.settings);
  await seedSettings(tx, settings, portfolio.settings);
  await seedSettings(tx, settings, shop.settings);
  await seedSettings(tx, configSettings, configurator.configSettings);
});

// Portfolio photos: seed/photos/<name> → private storage (portfolio/<name>), served by
// /media/portfolio/<name> once approved. Copied when missing or changed.
let photosCopied = 0;
for (const item of portfolio.items) {
  const name = item.file.replace("/media/portfolio/", "");
  const bytes = new Uint8Array(await readFile(new URL(`../seed/photos/${name}`, import.meta.url)));
  const key = `portfolio/${name}`;
  const size = await fileSize(key);
  if (size === bytes.length) continue;
  if (size !== null) await deleteFile(key);
  await writeBytes(key, bytes);
  photosCopied++;
}

console.log(
  [
    `products: ${catalog.products.length} (${counts.products} new, ${counts.productVersions} new versions)`,
    `configurator models: ${configurator.models.length} (${counts.models} new, ${counts.modelVersions} new versions)`,
    `box sizes: ${configurator.sizes.length}`,
    `portfolio items: ${portfolio.items.length} (${photosCopied} photos copied to storage)`,
    ...(counts.keptEdits.length
      ? [`kept back-office edits (seed differs): ${counts.keptEdits.join(", ")}`]
      : []),
  ].join("\n"),
);

await pool.end();
