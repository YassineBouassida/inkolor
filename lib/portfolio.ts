import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { portfolioItems, settings, type Localized } from "@/db/schema";
import { isPublicItem, previewAllPortfolio } from "./portfolio-rules";

export type PortfolioCategory = { slug: string; label: Localized };
export type PortfolioItem = typeof portfolioItems.$inferSelect;

/** Public portfolio items in display order. Cached; code that edits them clears "portfolio". */
export async function getPortfolio() {
  "use cache";
  cacheTag("portfolio");
  cacheLife("days");

  const previewAll = previewAllPortfolio(process.env);
  const rows = await db.select().from(portfolioItems).orderBy(asc(portfolioItems.sortOrder));
  const [categories] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, "portfolio.categories"));

  return {
    categories: (categories?.value ?? []) as PortfolioCategory[],
    items: rows.filter((item) => isPublicItem(item, previewAll)),
  };
}
