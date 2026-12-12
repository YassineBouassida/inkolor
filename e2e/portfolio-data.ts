import { db } from "../db/index.ts";
import { portfolioItems } from "../db/schema.ts";

// What the portfolio rule says right now: the shop approves and archives photos in the back
// office, so tests read the state instead of assuming the seed's.

export async function portfolioVisibility() {
  const rows = await db.select().from(portfolioItems);
  const isPublic = (row: (typeof rows)[number]) => row.clientApproved && !row.archived;
  return {
    /** Alt texts (French) of photos that must never appear on the site. */
    hidden: rows.filter((row) => !isPublic(row)).map((row) => row.alt.fr),
    /** Titles (French) of public client work (the workshop photo isn't client work). */
    shown: rows
      .filter((row) => isPublic(row) && !row.file.includes("atelier"))
      .map((row) => row.title.fr),
  };
}
