import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { productPrices, products } from "@/db/schema";
import { getFormCatalog } from "@/lib/catalog";
import { productSchema } from "@/lib/forms/definition";
import type { PriceRow } from "@/lib/pricing/price";
import { priceLayout } from "./price-layout";

// Prix (docs/BACK-OFFICE.md), admin only: what the price pages read. Straight from the database,
// not the "prices" cache: the shop sees what it saved, hidden products included.

/** Every product with a price table, and how many prices it has. */
export async function productsWithPrices() {
  const [rows, counts, catalog] = await Promise.all([
    db
      .select({
        id: products.id,
        category: products.category,
        enabled: products.enabled,
        schema: products.schema,
      })
      .from(products)
      .orderBy(asc(products.sortOrder)),
    db
      .select({
        productId: productPrices.productId,
        kind: productPrices.kind,
        count: sql<number>`count(*)`,
      })
      .from(productPrices)
      .groupBy(productPrices.productId, productPrices.kind),
    getFormCatalog(),
  ]);
  return rows.flatMap((row) => {
    const product = productSchema.safeParse(row.schema);
    if (!product.success) return [];
    const layout = priceLayout(product.data, catalog);
    if (!layout) return [];
    const count = (kind: "grid" | "area" | "addon") =>
      Number(counts.find((entry) => entry.productId === row.id && entry.kind === kind)?.count ?? 0);
    return [
      {
        id: row.id,
        category: row.category,
        enabled: row.enabled,
        name: product.data.name,
        mode: layout.mode,
        prices: count(layout.mode),
        addons: count("addon"),
      },
    ];
  });
}

/** One product's table: its layout and its saved rows. Null when it has no table. */
export async function productPriceTable(id: number) {
  const [[row], catalog] = await Promise.all([
    db.select().from(products).where(eq(products.id, id)),
    getFormCatalog(),
  ]);
  if (!row) return null;
  const product = productSchema.safeParse(row.schema);
  if (!product.success) return null;
  const layout = priceLayout(product.data, catalog);
  if (!layout) return null;
  const rows: PriceRow[] = await db
    .select({
      kind: productPrices.kind,
      combo: productPrices.combo,
      quantity: productPrices.quantity,
      unit: productPrices.unit,
      amount: productPrices.amount,
    })
    .from(productPrices)
    .where(eq(productPrices.productId, id));
  return { id: row.id, slug: row.slug, enabled: row.enabled, product: product.data, layout, rows };
}
