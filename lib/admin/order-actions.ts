"use server";

import { and, eq, isNull, max } from "drizzle-orm";
import { after } from "next/server";
import * as z from "zod";
import { db } from "@/db";
import { orderProofs, orders, uploads } from "@/db/schema";
import { orderLink } from "@/lib/account/access";
import { proofSentEmail } from "@/lib/account/emails";
import { sendEmail } from "@/lib/email";
import { logAction } from "./audit";
import { backOfficeAction } from "./guard";
import { bt } from "./i18n";

// Commandes (docs/PLAN.md P3.4): send a BAT to the customer. The file is uploaded first (purpose
// "bat", back office only); this attaches it as the order's next version, sets the order to "BAT
// envoyé" and emails the customer the order's link to approve it or ask for a correction. The rest
// of the production board is P3.5.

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
