"use server";

import { and, eq, isNull, max } from "drizzle-orm";
import { after } from "next/server";
import * as z from "zod";
import { db } from "@/db";
import { orderProofs, orderStatuses, orders, paymentStatuses, uploads } from "@/db/schema";
import { orderLink } from "@/lib/account/access";
import { orderStatusEmail, proofSentEmail } from "@/lib/account/emails";
import { isNotified } from "@/lib/account/rules";
import { sendEmail } from "@/lib/email";
import { logAction } from "./audit";
import { backOfficeAction } from "./guard";
import { bt } from "./i18n";

// Commandes (docs/PLAN.md P3.4, P3.5): send a BAT to the customer, and follow an order up.
// The BAT's file is uploaded first (purpose "bat", back office only); sendProof attaches it as the
// order's next version, sets the order to "BAT envoyé" and emails the customer the order's link to
// approve it or ask for a correction.

export type OrderActionResult = { ok: true } | { ok: false; error: string };

const proofInput = z.object({
  orderId: z.number().int(),
  uploadId: z.uuid(),
  note: z.string().max(2000).default(""),
});

export async function sendProof(raw: z.input<typeof proofInput>): Promise<OrderActionResult> {
  const user = await backOfficeAction();
  const input = proofInput.safeParse(raw);
  if (!input.success) return { ok: false, error: bt("orders.proofs.errors.failed") };
  const [order] = await db.select().from(orders).where(eq(orders.id, input.data.orderId));
  if (!order) return { ok: false, error: bt("orders.proofs.errors.failed") };
  if (order.status === "cancelled" || order.status === "delivered") {
    return { ok: false, error: bt("orders.proofs.errors.closed") };
  }
  const [file] = await db
    .select({ id: uploads.id })
    .from(uploads)
    .where(
      and(
        eq(uploads.id, input.data.uploadId),
        eq(uploads.purpose, "bat"),
        eq(uploads.status, "uploaded"),
        isNull(uploads.orderId),
      ),
    );
  if (!file) return { ok: false, error: bt("orders.proofs.errors.file") };
  const note = input.data.note.trim() || null;

  const version = await db.transaction(async (tx) => {
    const [{ last }] = await tx
      .select({ last: max(orderProofs.version) })
      .from(orderProofs)
      .where(eq(orderProofs.orderId, order.id));
    const next = (last ?? 0) + 1;
    await tx.update(uploads).set({ orderId: order.id }).where(eq(uploads.id, file.id));
    await tx.insert(orderProofs).values({
      orderId: order.id,
      uploadId: file.id,
      version: next,
      note,
      createdBy: user.id,
    });
    await tx.update(orders).set({ status: "proof_sent" }).where(eq(orders.id, order.id));
    const entry = { userId: user.id, entityType: "order", entityId: order.id } as const;
    if (order.status !== "proof_sent") {
      await logAction(
        { ...entry, action: "status_changed", data: { from: order.status, to: "proof_sent" } },
        tx,
      );
    }
    await logAction({ ...entry, action: "proof_sent", data: { version: next } }, tx);
    return next;
  });

  after(async () => {
    try {
      await sendEmail(
        proofSentEmail({
          to: order.email,
          locale: order.locale,
          name: order.name,
          reference: order.reference,
          version,
          note,
          url: orderLink(order.id, order.locale),
        }),
      );
    } catch (error) {
      console.error(`Order ${order.reference}: the BAT email failed.`, error);
    }
  });
  return { ok: true };
}

const followUpInput = z.object({
  status: z.enum(orderStatuses),
  paymentStatus: z.enum(paymentStatuses),
  internalNotes: z.string().max(5000).default(""),
  /** Email the customer about the new status (for the statuses that have an email). */
  notify: z.boolean().default(true),
});

/**
 * The production board's follow-up (P3.5): status, payment status, internal notes. Each change is
 * logged; a new status the customer should know about emails them (if asked) with the order's
 * link. "BAT envoyé" comes only from sending a BAT.
 */
export async function updateOrderFollowUp(
  id: number,
  raw: z.input<typeof followUpInput>,
): Promise<OrderActionResult> {
  const user = await backOfficeAction();
  const input = followUpInput.safeParse(raw);
  if (!input.success || !Number.isInteger(id)) {
    return { ok: false, error: bt("orders.follow.errors.failed") };
  }
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order) return { ok: false, error: bt("orders.follow.errors.failed") };
  const { status, paymentStatus, notify } = input.data;
  const internalNotes = input.data.internalNotes.trim() || null;
  if (status === "proof_sent" && order.status !== "proof_sent") {
    return { ok: false, error: bt("orders.follow.errors.proofSent") };
  }

  await db.transaction(async (tx) => {
    await tx.update(orders).set({ status, paymentStatus, internalNotes }).where(eq(orders.id, id));
    const entry = { userId: user.id, entityType: "order", entityId: id } as const;
    if (status !== order.status) {
      await logAction(
        { ...entry, action: "status_changed", data: { from: order.status, to: status } },
        tx,
      );
    }
    if (paymentStatus !== order.paymentStatus) {
      await logAction(
        {
          ...entry,
          action: "payment_changed",
          data: { from: order.paymentStatus, to: paymentStatus },
        },
        tx,
      );
    }
    if (internalNotes !== order.internalNotes) {
      await logAction({ ...entry, action: "notes_changed" }, tx);
    }
  });

  if (notify && status !== order.status && isNotified(status)) {
    after(async () => {
      try {
        await sendEmail(
          orderStatusEmail({
            to: order.email,
            locale: order.locale,
            name: order.name,
            reference: order.reference,
            status,
            fulfilment: order.fulfilment,
            url: orderLink(order.id, order.locale),
          }),
        );
        await logAction({
          userId: user.id,
          action: "status_emailed",
          entityType: "order",
          entityId: id,
          data: { to: order.email },
        });
      } catch (error) {
        console.error(`Order ${order.reference}: the status email failed.`, error);
      }
    });
  }
  return { ok: true };
}

export async function setOrderArchived(id: number, archived: boolean): Promise<OrderActionResult> {
  const user = await backOfficeAction();
  if (!Number.isInteger(id)) return { ok: false, error: bt("orders.follow.errors.failed") };
  const [result] = await db
    .update(orders)
    .set({ archived: archived === true })
    .where(eq(orders.id, id));
  if (result.affectedRows === 0) return { ok: false, error: bt("orders.follow.errors.failed") };
  await logAction({
    userId: user.id,
    action: archived ? "archived" : "unarchived",
    entityType: "order",
    entityId: id,
  });
  return { ok: true };
}
