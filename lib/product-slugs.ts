import { eq } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";

// For proxy.ts: is /produits/<slug> a product? The page can't answer with a real 404 itself
// (with cache components it starts streaming with status 200 before calling notFound()), so the
// proxy sends unknown slugs to the 404 page. Kept in memory for a minute, outside the "catalog"
// cache tag: a product enabled or disabled shows up here within that minute.

const ttlMs = 60_000;
let cached: { slugs: Set<string>; at: number } | null = null;

export async function isProductSlug(slug: string) {
  if (!cached || Date.now() - cached.at > ttlMs) {
    try {
      const rows = await db
        .select({ slug: products.slug })
        .from(products)
        .where(eq(products.enabled, true));
      cached = { slugs: new Set(rows.map((row) => row.slug)), at: Date.now() };
    } catch (error) {
      // Let the page answer (it calls notFound() too) rather than fail every product page.
      console.error("Product slugs unavailable:", error);
      return true;
    }
  }
  return cached.slugs.has(slug);
}
