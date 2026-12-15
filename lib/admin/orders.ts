import { and, asc, count, desc, eq, like, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  orderItems,
  orderProofs,
  orderStatuses,
  orders,
  quoteRequests,
  uploads,
} from "@/db/schema";
import { normalizePhone } from "@/lib/shop";

// Commandes (docs/PLAN.md P3.3–P3.5): what the back office reads. The board and the list (with
// filters and search), each order with its files and BATs, the dashboard's counts.

export type OrderStatus = (typeof orderStatuses)[number];
export type OrderFilters = { q?: string; status?: OrderStatus; archived?: boolean };

export function parseOrderFilters(params: Record<string, string | string[] | undefined>) {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
  };
  const status = one("statut");
  return {
    q: one("q")?.slice(0, 100),
    status: orderStatuses.find((value) => value === status),
    archived: one("archives") === "1",
  } satisfies OrderFilters;
}

function where(filters: OrderFilters) {
  const conditions: SQL[] = [eq(orders.archived, filters.archived ?? false)];
  if (filters.status) conditions.push(eq(orders.status, filters.status));
  if (filters.q) {
    const text = `%${filters.q.replace(/[\\%_]/g, "\\$&")}%`;
    const phone = normalizePhone(filters.q);
    const digits = filters.q.replace(/\D/g, "");
    const search = [
      like(orders.reference, text),
      like(orders.name, text),
      like(orders.company, text),
      like(orders.email, text),
    ];
    if (phone) search.push(eq(orders.phone, phone));
    else if (digits.length >= 4) search.push(like(orders.phone, `%${digits}%`));
    conditions.push(or(...search) as SQL);
  }
  return and(...conditions);
}

/** Orders for the board and the list, newest first (the board shows at most 300). */
export async function listOrders(filters: OrderFilters = {}, limit = 300) {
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
    .where(where(filters))
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(limit);
}

/** How many open orders have each status, for the dashboard. */
export async function orderCounts() {
  const rows = await db
    .select({ status: orders.status, total: count() })
    .from(orders)
    .where(eq(orders.archived, false))
    .groupBy(orders.status);
  return (...statuses: OrderStatus[]) =>
    rows
      .filter((row) => statuses.includes(row.status))
      .reduce((sum, row) => sum + Number(row.total), 0);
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
