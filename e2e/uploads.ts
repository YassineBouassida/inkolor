import { eq, like } from "drizzle-orm";
import { db } from "../db/index.ts";
import { uploads } from "../db/schema.ts";
import { deleteFile } from "../lib/storage/local.ts";

/**
 * Deletes the test files (named "e2e-…"), including those removed in a form: until quote
 * requests attach them (P1.10), removing a file only drops it from the form.
 */
export async function removeE2eUploads() {
  const rows = await db.select().from(uploads).where(like(uploads.originalName, "e2e-%"));
  for (const row of rows) {
    await deleteFile(row.storageKey);
    await db.delete(uploads).where(eq(uploads.id, row.id));
  }
}
