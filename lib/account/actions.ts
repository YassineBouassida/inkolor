"use server";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { after } from "next/server";
import * as z from "zod";
import { db } from "@/db";
import { cartItems, orderItems, orderProofs, orders, uploads } from "@/db/schema";
import { logAction } from "@/lib/admin/audit";
import { getFormCatalog, getProduct } from "@/lib/catalog";
import { sendEmail } from "@/lib/email";
import { buildZodSchema, type FormValues } from "@/lib/forms/engine";
import { ensureCartId, maxCartItems, setCartCount } from "@/lib/orders/cart";
import { price } from "@/lib/pricing/price";
import { getPriceTable } from "@/lib/pricing/tables";
import { quoteRecipients } from "@/lib/quotes/create";
import { siteUrl } from "@/lib/site-url";
import { accessibleOrder, type OrderAccess } from "./access";
import { filesOpen } from "./rules";
import { shopNoticeEmail, type ShopNotice } from "./emails";

// What a customer does on their order (docs/PLAN.md P3.4), signed in or through the order's
// signed link: send or replace print files until the BAT is approved, send the payment proof,
// approve the BAT or ask for a correction, order the same again. Each action checks the access
// itself; the shop is told by email (after the answer: a failed email loses nothing).

export type AccountResult = { ok: true } | { ok: false; error: string };
type Order = typeof orders.$inferSelect;

function notifyShop(order: Order, notice: ShopNotice) {
  after(async () => {
    try {
      const to = await quoteRecipients();
      if (to.length === 0) return;
      await sendEmail(
        shopNoticeEmail(
          {
            to,
            name: order.name,
            reference: order.reference,
            adminUrl: `${siteUrl}/admin/commandes/${order.id}`,
          },
          notice,
        ),
      );
    } catch (error) {
      console.error(`Order ${order.reference}: the shop notice failed.`, error);
    }
  });
}

/** Free uploads of this purpose (finished, not attached anywhere yet). */
async function freeUploads(ids: string[], purpose: "artwork" | "payment_proof") {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: uploads.id, name: uploads.originalName })
    .from(uploads)
    .where(
      and(
        inArray(uploads.id, ids),
        eq(uploads.purpose, purpose),
        eq(uploads.status, "uploaded"),
        isNull(uploads.orderId),
        isNull(uploads.quoteRequestId),
      ),
    );
  // Not one waiting in a cart either.
  const carts = await db.select({ artwork: cartItems.artwork }).from(cartItems);
  const inCarts = new Set(carts.flatMap((row) => row.artwork));
  return rows.filter((row) => !inCarts.has(row.id));
}

const filesInput = z.object({
  orderId: z.number().int(),
  uploadIds: z.array(z.uuid()).min(1).max(10),
  /** A print file of the order this one replaces. */
  replaces: z.uuid().nullable().default(null),
});

export async function addOrderFiles(
  access: OrderAccess,
  raw: z.input<typeof filesInput>,
): Promise<AccountResult> {
  const input = filesInput.safeParse(raw);
  if (!input.success) return { ok: false, error: "server" };
  const order = await accessibleOrder(input.data.orderId, access);
  if (!order) return { ok: false, error: "access" };
  if (!filesOpen(order.status)) return { ok: false, error: "closed" };
  const files = await freeUploads(input.data.uploadIds, "artwork");
  if (files.length === 0) return { ok: false, error: "server" };
  const { replaces } = input.data;
  if (replaces) {
    const [old] = await db
      .select({ id: uploads.id })
      .from(uploads)
      .where(
        and(
          eq(uploads.id, replaces),
          eq(uploads.orderId, order.id),
          eq(uploads.purpose, "artwork"),
          isNull(uploads.replacedAt),
        ),
      );
    if (!old) return { ok: false, error: "server" };
  }
  await db.transaction(async (tx) => {
    await tx
      .update(uploads)
      .set({ orderId: order.id })
      .where(
        and(
          inArray(
            uploads.id,
            files.map((file) => file.id),
          ),
          isNull(uploads.orderId),
        ),
      );
    // The old file stays with the order, marked replaced: nothing is deleted.
    if (replaces) {
      await tx.update(uploads).set({ replacedAt: new Date() }).where(eq(uploads.id, replaces));
    }
    await logAction(
      {
        userId: null,
        action: replaces ? "file_replaced" : "files_added",
        entityType: "order",
        entityId: order.id,
        data: { files: files.map((file) => file.name).join(", ") },
      },
      tx,
    );
  });
  notifyShop(order, { kind: "files", files: files.map((file) => file.name) });
  return { ok: true };
}

export async function addPaymentProof(
  access: OrderAccess,
  raw: { orderId: number; uploadId: string },
): Promise<AccountResult> {
  const order = await accessibleOrder(Number(raw?.orderId), access);
  if (!order) return { ok: false, error: "access" };
  if (order.paymentMethod === "cash" || order.paymentStatus === "paid") {
    return { ok: false, error: "closed" };
  }
  const id = z.uuid().safeParse(raw.uploadId);
  const [file] = id.success ? await freeUploads([id.data], "payment_proof") : [];
  if (!file) return { ok: false, error: "server" };
  await db.transaction(async (tx) => {
    await tx.update(uploads).set({ orderId: order.id }).where(eq(uploads.id, file.id));
    if (order.paymentStatus === "pending") {
      await tx
        .update(orders)
        .set({ paymentStatus: "proof_received" })
        .where(eq(orders.id, order.id));
    }
    await logAction(
      {
        userId: null,
        action: "payment_proof_added",
        entityType: "order",
        entityId: order.id,
        data: { file: file.name },
      },
      tx,
    );
  });
  notifyShop(order, { kind: "paymentProof" });
  return { ok: true };
}

const decisionInput = z.object({
  orderId: z.number().int(),
  proofId: z.number().int(),
  decision: z.enum(["approve", "reject"]),
  comment: z.string().max(5000).default(""),
});

export async function decideProof(
  access: OrderAccess,
  raw: z.input<typeof decisionInput>,
): Promise<AccountResult> {
  const input = decisionInput.safeParse(raw);
  if (!input.success) return { ok: false, error: "server" };
  const order = await accessibleOrder(input.data.orderId, access);
  if (!order) return { ok: false, error: "access" };
  const comment = input.data.comment.trim();
  const approve = input.data.decision === "approve";
  if (!approve && (comment.length < 3 || comment.length > 2000)) {
    return { ok: false, error: "comment" };
  }
  // Only the latest version, still waiting, of an order whose BAT was sent.
  const [latest] = await db
    .select()
    .from(orderProofs)
    .where(eq(orderProofs.orderId, order.id))
    .orderBy(desc(orderProofs.version))
    .limit(1);
  if (
    !latest ||
    latest.id !== input.data.proofId ||
    latest.status !== "pending" ||
    order.status !== "proof_sent"
  ) {
    return { ok: false, error: "closed" };
  }

  const changed = await db.transaction(async (tx) => {
    const [result] = await tx
      .update(orderProofs)
      .set({
        status: approve ? "approved" : "rejected",
        comment: comment || null,
        decidedAt: new Date(),
      })
      .where(and(eq(orderProofs.id, latest.id), eq(orderProofs.status, "pending")));
    if (result.affectedRows === 0) return false;
    // Approved: production can start. A correction: back to the files.
    const status = approve ? "proof_approved" : "file_check";
    await tx.update(orders).set({ status }).where(eq(orders.id, order.id));
    const entry = { userId: null, entityType: "order", entityId: order.id } as const;
    await logAction(
      { ...entry, action: "status_changed", data: { from: order.status, to: status } },
      tx,
    );
    await logAction(
      {
        ...entry,
        action: approve ? "proof_approved" : "proof_rejected",
        data: { version: latest.version, ...(comment ? { comment } : {}) },
      },
      tx,
    );
    return true;
  });
  if (!changed) return { ok: false, error: "closed" };
  notifyShop(
    order,
    approve
      ? { kind: "proofApproved", version: latest.version }
      : { kind: "proofRejected", version: latest.version, comment },
  );
  return { ok: true };
}

export type ReorderResult =
  { ok: true; added: number; skipped: number } | { ok: false; error: string };

/**
 * "Commander à nouveau": the order's lines back into the cart, checked and priced as the products
 * are now. A line that can't be ordered online any more is skipped (the customer is told). The
 * shop reuses the files of the first order.
 */
export async function reorder(access: OrderAccess, orderId: number): Promise<ReorderResult> {
  const order = await accessibleOrder(Number(orderId), access);
  if (!order) return { ok: false, error: "access" };
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const catalog = await getFormCatalog();
  const lines: { productId: number; productVersion: number; values: FormValues }[] = [];
  let skipped = 0;
  for (const item of items) {
    const slug = item.config?.product;
    const found = typeof slug === "string" ? await getProduct(slug) : null;
    const parsed = found
      ? buildZodSchema(found.product, catalog).safeParse(item.config?.values)
      : null;
    if (!found || !parsed?.success) {
      skipped++;
      continue;
    }
    const values = parsed.data as FormValues;
    const table = await getPriceTable(found.id);
    if (price(found.product, catalog, values, table.rows, table.vatBasisPoints).kind !== "price") {
      skipped++;
      continue;
    }
    lines.push({ productId: found.id, productVersion: found.version, values });
  }
  if (lines.length === 0) return { ok: true, added: 0, skipped };

  const cartId = await ensureCartId();
  const current = await db
    .select({ id: cartItems.id })
    .from(cartItems)
    .where(eq(cartItems.cartId, cartId));
  const room = Math.max(0, maxCartItems - current.length);
  const added = lines.slice(0, room);
  if (added.length > 0) {
    await db.insert(cartItems).values(
      added.map((line) => ({
        ...line,
        cartId,
        artwork: [],
        reorderOf: order.reference,
      })),
    );
  }
  await setCartCount(current.length + added.length);
  return { ok: true, added: added.length, skipped: skipped + (lines.length - added.length) };
}
