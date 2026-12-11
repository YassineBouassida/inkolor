import { and, asc, eq, inArray } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { products, settings } from "@/db/schema";
import { catalogSchema, productSchema, type Catalog, type Product } from "@/lib/forms/definition";

/** Enabled products of some categories, in catalogue order, with their full definition. */
export async function getProductsInCategories(categories: readonly string[]) {
  "use cache";
  cacheTag("catalog");
  cacheLife("days");

  const rows = await db
    .select({ slug: products.slug, schema: products.schema })
    .from(products)
    .where(and(eq(products.enabled, true), inArray(products.category, [...categories])))
    .orderBy(asc(products.sortOrder));
  return rows.map((row) => row.schema);
}

/** An enabled product, its id and the version its form is built from, or null. */
export async function getProduct(
  slug: string,
): Promise<{ id: number; product: Product; version: number } | null> {
  "use cache";
  cacheTag("catalog");
  cacheLife("days");

  const [row] = await db
    .select({ id: products.id, schema: products.schema, version: products.version })
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.enabled, true)));
  if (!row) return null;
  return { id: row.id, product: productSchema.parse(row.schema), version: row.version };
}

/** Option sets and common fields shared by every product form. */
export async function getFormCatalog(): Promise<Catalog> {
  "use cache";
  cacheTag("catalog");
  cacheLife("days");

  const rows = await db
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, ["catalog.optionSets", "catalog.commonFields"]));
  const values = new Map(rows.map((row) => [row.key, row.value]));
  return catalogSchema.parse({
    optionSets: values.get("catalog.optionSets"),
    commonFields: values.get("catalog.commonFields"),
  });
}

/** Slugs of the enabled products, for static pages. */
export async function getProductSlugs() {
  "use cache";
  cacheTag("catalog");
  cacheLife("days");

  const rows = await db
    .select({ slug: products.slug })
    .from(products)
    .where(eq(products.enabled, true))
    .orderBy(asc(products.sortOrder));
  return rows.map((row) => row.slug);
}
