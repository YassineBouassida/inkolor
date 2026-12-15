import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "../db/index.ts";
import {
  auditLog,
  orderProofs,
  orders,
  portfolioItems,
  quoteRequests,
  uploads,
} from "../db/schema.ts";
import { deleteFile } from "../lib/storage/local.ts";

/**
 * Deletes the test files (named "e2e-…"), including those removed in a form: removing a file
 * only drops it from the form (`pnpm uploads:clean` deletes them on a real server).
 */
export async function removeE2eUploads() {
  const rows = await db.select().from(uploads).where(like(uploads.originalName, "e2e-%"));
  for (const row of rows) {
    await deleteFile(row.storageKey);
    await db.delete(uploads).where(eq(uploads.id, row.id));
  }
}

/** Deletes the test quote requests (customer named "E2E …") and their files. */
export async function removeE2eQuotes() {
  const quotes = await db
    .select({ id: quoteRequests.id })
    .from(quoteRequests)
    .where(like(quoteRequests.name, "E2E %"));
  const ids = quotes.map((quote) => quote.id);
  if (ids.length === 0) return;
  const files = await db.select().from(uploads).where(inArray(uploads.quoteRequestId, ids));
  for (const file of files) {
    await deleteFile(file.storageKey);
    await db.delete(uploads).where(eq(uploads.id, file.id));
  }
  await db
    .delete(auditLog)
    .where(and(eq(auditLog.entityType, "quote"), inArray(auditLog.entityId, ids.map(String))));
  await db.delete(quoteRequests).where(inArray(quoteRequests.id, ids));
}

/** Deletes the test portfolio photos (title "E2E …"), their files and journal entries. */
export async function removeE2ePortfolio() {
  const items = await db.select().from(portfolioItems);
  for (const item of items.filter((row) => row.title.fr.startsWith("E2E"))) {
    const name = item.file.replace("/media/portfolio/", "");
    if (name !== item.file) await deleteFile(`portfolio/${name}`);
    await db
      .delete(auditLog)
      .where(and(eq(auditLog.entityType, "portfolio"), eq(auditLog.entityId, String(item.id))));
    await db.delete(portfolioItems).where(eq(portfolioItems.id, item.id));
  }
}

/** Deletes the test orders (customer named "E2E …"), their files and journal entries. */
export async function removeE2eOrders() {
  const rows = await db.select({ id: orders.id }).from(orders).where(like(orders.name, "E2E %"));
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) return;
  // The BATs point at their files: they go first.
  await db.delete(orderProofs).where(inArray(orderProofs.orderId, ids));
  const files = await db.select().from(uploads).where(inArray(uploads.orderId, ids));
  for (const file of files) {
    await deleteFile(file.storageKey);
    await db.delete(uploads).where(eq(uploads.id, file.id));
  }
  await db
    .delete(auditLog)
    .where(and(eq(auditLog.entityType, "order"), inArray(auditLog.entityId, ids.map(String))));
  await db.delete(orders).where(inArray(orders.id, ids));
}
