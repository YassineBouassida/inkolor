import { and, asc, eq, inArray } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { products } from "@/db/schema";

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
