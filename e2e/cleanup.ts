import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "../db/index.ts";
import { auditLog, quoteRequests, uploads } from "../db/schema.ts";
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
