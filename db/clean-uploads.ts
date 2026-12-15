import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import { deleteFile } from "../lib/storage/local.ts";
import { db, pool } from "./index.ts";
import { cartItems, uploads } from "./schema.ts";

// Deletes customer files never attached to a request or an order: uploaded, then removed from
// the form or the form left. Files still in a cart are kept as long as the cart (30 days, like
// its cookie); older cart lines go first. Run it daily on the server (cron):
// pnpm uploads:clean [--days 2]

const days = Number(process.argv[process.argv.indexOf("--days") + 1]) || 2;
const before = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const cartBefore = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

const [carts] = await db.delete(cartItems).where(lt(cartItems.updatedAt, cartBefore));
const inCarts = new Set(
  (await db.select({ artwork: cartItems.artwork }).from(cartItems)).flatMap((row) => row.artwork),
);

// Only what visitors upload: files the shop makes (dieline, quote PDF, BAT) are never touched.
const stale = (
  await db
    .select({ id: uploads.id, storageKey: uploads.storageKey })
    .from(uploads)
    .where(
      and(
        isNull(uploads.quoteRequestId),
        isNull(uploads.orderId),
        inArray(uploads.purpose, ["artwork", "photo", "snapshot", "payment_proof"]),
        lt(uploads.createdAt, before),
      ),
    )
).filter((upload) => !inCarts.has(upload.id));

for (const upload of stale) {
  await deleteFile(upload.storageKey);
  await db.delete(uploads).where(eq(uploads.id, upload.id));
}
console.log(
  `${carts.affectedRows} cart line(s) older than 30 days and ${stale.length} unattached upload(s) older than ${days} day(s) deleted.`,
);
await pool.end();
