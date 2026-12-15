import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orderProofs, orders, quoteRequests, uploads } from "@/db/schema";

// Commandes (docs/PLAN.md P3.3, P3.4): what the back office reads. The production board, statuses
// and payment follow-up come with P3.5; for now the shop sees each order, its files and its BATs.

/** The latest orders, newest first. */
export async function listOrders(limit = 100) {
  return db
    .select({
      id: orders.id,
      reference: orders.reference,
      createdAt: orders.createdAt,
      name: orders.name,
      company: orders.company,
      phone: orders.phone,
      fulfilment: orders.fulfilment,
      paymentMethod: orders.paymentMethod,
      paymentStatus: orders.paymentStatus,
      status: orders.status,
      totalTtcMillimes: orders.totalTtcMillimes,
    })
    .from(orders)
    .where(eq(orders.archived, false))
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(limit);
}

export async function getOrder(id: number) {
  const [[order], items, files, proofs] = await Promise.all([
    db
      .select({ order: orders, quoteReference: quoteRequests.reference })
      .from(orders)
      .leftJoin(quoteRequests, eq(quoteRequests.id, orders.quoteRequestId))
      .where(eq(orders.id, id)),
    db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, id))
      .orderBy(asc(orderItems.position)),
    db
      .select({
        id: uploads.id,
        name: uploads.originalName,
        purpose: uploads.purpose,
        sizeBytes: uploads.sizeBytes,
        replacedAt: uploads.replacedAt,
        createdAt: uploads.createdAt,
      })
      .from(uploads)
      .where(eq(uploads.orderId, id))
      .orderBy(asc(uploads.createdAt)),
    db
      .select()
      .from(orderProofs)
      .where(eq(orderProofs.orderId, id))
      .orderBy(desc(orderProofs.version)),
  ]);
  if (!order) return null;
  return { ...order.order, quoteReference: order.quoteReference, items, files, proofs };
}
