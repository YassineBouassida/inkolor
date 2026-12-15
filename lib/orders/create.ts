import { and, asc, desc, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { cartItems, orderItems, orders, uploads, type OrderLine } from "@/db/schema";
import { logAction } from "@/lib/admin/audit";
import { isDuplicateKey } from "@/lib/quotes/create";
import { nextReference, referencePrefix } from "@/lib/quotes/reference";

// Stores an order (docs/PLAN.md P3.3) from the cart or from an accepted quote: reference
// "CMD-2026-0001", its lines, its files, and the cart emptied, all in one transaction.

export type NewOrderItem = {
  productId: number | null;
  productVersion: number | null;
  config: Record<string, unknown> | null;
  designation: string;
  summary: { fr: OrderLine[]; ar: OrderLine[] };
  quantity: number;
  totalHtMillimes: number;
};

export type NewOrder = Omit<
  typeof orders.$inferInsert,
  "id" | "reference" | "status" | "createdAt" | "updatedAt" | "archived" | "internalNotes"
> & {
  items: NewOrderItem[];
  /** Print files and the payment proof (`uploads` ids): only free, finished uploads. */
  uploadIds: string[];
  /** The cart lines ordered: they must all still be there, or nothing is stored. */
  cart: { id: string; itemIds: number[] } | null;
};

/** Thrown when the cart changed while the order was being placed (a second click, another tab). */
export class CartChangedError extends Error {}

export async function createOrder(input: NewOrder) {
  const { items, uploadIds, cart, ...order } = input;
  for (let attempt = 1; ; attempt++) {
    try {
      const created = await db.transaction(async (tx) => {
        if (cart) {
          const [removed] = await tx
            .delete(cartItems)
            .where(and(eq(cartItems.cartId, cart.id), inArray(cartItems.id, cart.itemIds)));
          if (removed.affectedRows !== cart.itemIds.length) throw new CartChangedError();
        }
        const prefix = referencePrefix(new Date(), "CMD");
        const [last] = await tx
          .select({ reference: orders.reference })
          .from(orders)
          .where(like(orders.reference, `${prefix}%`))
          .orderBy(desc(sql`char_length(${orders.reference})`), desc(orders.reference))
          .limit(1);
        const reference = nextReference(prefix, last?.reference ?? null);
        const [{ id }] = await tx
          .insert(orders)
          .values({ ...order, reference })
          .$returningId();
        await tx
          .insert(orderItems)
          .values(items.map((item, position) => ({ ...item, orderId: id, position })));
        if (uploadIds.length > 0) {
          await tx
            .update(uploads)
            .set({ orderId: id })
            .where(
              and(
                inArray(uploads.id, uploadIds),
                isNull(uploads.orderId),
                isNull(uploads.quoteRequestId),
                eq(uploads.status, "uploaded"),
              ),
            );
        }
        await logAction(
          {
            userId: null,
            action: "created",
            entityType: "order",
            entityId: id,
            data: { reference },
          },
          tx,
        );
        if (order.quoteRequestId) {
          await logAction(
            {
              userId: null,
              action: "order_created",
              entityType: "quote",
              entityId: order.quoteRequestId,
              data: { reference },
            },
            tx,
          );
        }
        return { id, reference };
      });
      const files = await db
        .select({ name: uploads.originalName, purpose: uploads.purpose })
        .from(uploads)
        .where(eq(uploads.orderId, created.id))
        .orderBy(asc(uploads.createdAt));
      return { ...created, files };
    } catch (error) {
      if (attempt < 5 && isDuplicateKey(error)) continue;
      throw error;
    }
  }
}
