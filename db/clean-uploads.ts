import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import { deleteFile } from "../lib/storage/local.ts";
import { db, pool } from "./index.ts";
import { uploads } from "./schema.ts";

// Deletes customer files never attached to a request: uploaded, then removed from the form or
// the form left. Run it daily on the server (cron): pnpm uploads:clean [--days 2]

const days = Number(process.argv[process.argv.indexOf("--days") + 1]) || 2;
const before = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

// Only what visitors upload: files the shop makes (dieline, quote PDF, BAT) are never touched.
const stale = await db
  .select({ id: uploads.id, storageKey: uploads.storageKey })
  .from(uploads)
  .where(
    and(
      isNull(uploads.quoteRequestId),
      inArray(uploads.purpose, ["artwork", "photo", "snapshot"]),
      lt(uploads.createdAt, before),
    ),
  );

for (const upload of stale) {
  await deleteFile(upload.storageKey);
  await db.delete(uploads).where(eq(uploads.id, upload.id));
}
console.log(`${stale.length} unattached upload(s) older than ${days} day(s) deleted.`);
await pool.end();
