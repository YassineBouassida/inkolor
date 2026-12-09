import { asc, eq, inArray } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { products, settings, type Localized } from "@/db/schema";
import type { ShopContact } from "@/lib/shop";

export type MenuCategory = {
  slug: string;
  name: Localized;
  products: { slug: string; name: Localized }[];
};

/**
 * What every public page shows around its content: the shop's contact details and the product
 * menu. Cached: code that edits settings or products must call revalidateTag("settings") or
 * revalidateTag("catalog"); a change made directly in the database shows up only after that.
 */
export async function getSiteData() {
  "use cache";
  cacheTag("settings", "catalog");
  cacheLife("days");

  const rows = await db
    .select()
    .from(settings)
    .where(inArray(settings.key, ["shop.contact", "catalog.categories"]));
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const contact = values.get("shop.contact") as ShopContact | undefined;
  const categories = values.get("catalog.categories") as
    Omit<MenuCategory, "products">[] | undefined;
  if (!contact || !categories) throw new Error("Shop settings are missing: run `pnpm db:seed`.");

  const enabled = await db
    .select({ slug: products.slug, category: products.category, schema: products.schema })
    .from(products)
    .where(eq(products.enabled, true))
    .orderBy(asc(products.sortOrder));

  const menu: MenuCategory[] = categories
    .map((category) => ({
      slug: category.slug,
      name: category.name,
      products: enabled
        .filter((product) => product.category === category.slug)
        .map((product) => ({ slug: product.slug, name: product.schema.name })),
    }))
    .filter((category) => category.products.length > 0);

  return { contact, menu, year: new Date().getFullYear() };
}
