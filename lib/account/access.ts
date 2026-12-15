import { and, desc, eq, or } from "drizzle-orm";
import { headers } from "next/headers";
import * as z from "zod";
import { db } from "@/db";
import { configModels, orders, products, quoteRequests } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import { auth } from "@/lib/auth";
import { localizedPath } from "@/lib/auth-paths";
import { siteUrl } from "@/lib/site-url";
import { signedQuery, verifySignature } from "@/lib/storage/signing";

// Who may see a customer's orders and requests (docs/PLAN.md P3.4): the customer signed in with
// the email they were made with (or the account they were made from), or anyone holding the
// signed link of an order sent by email (the BAT can be approved without logging in first).

const linkDays = 90;

/** The signed query of an order's link, as the page and its actions receive it. */
export const orderAccessInput = z.object({
  expires: z.string().max(20).default(""),
  signature: z.string().max(100).default(""),
});
export type OrderAccess = z.input<typeof orderAccessInput>;

/** The customer's link to an order (in its emails). */
export function orderLink(id: number, locale: Locale) {
  const query = signedQuery("order", String(id), linkDays * 24 * 60 * 60);
  return `${siteUrl}${localizedPath(locale, `/compte/commandes/${id}`)}?${query}`;
}

/** The signed-in customer, if any (any role: the team can have orders too). */
export async function currentCustomer() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
}

const owns = (user: { id: string; email: string }) =>
  or(eq(orders.email, user.email), eq(orders.customerId, user.id));

/** The order, if this visitor may see it: through its signed link or their account. */
export async function accessibleOrder(id: number, access: OrderAccess | null) {
  if (!Number.isInteger(id) || id < 1) return null;
  const query = orderAccessInput.safeParse(access ?? {});
  const signed =
    query.success &&
    verifySignature(
      "order",
      String(id),
      new URLSearchParams({ expires: query.data.expires, signature: query.data.signature }),
    );
  if (signed) {
    const [order] = await db.select().from(orders).where(eq(orders.id, id));
    return order ?? null;
  }
  const user = await currentCustomer();
  if (!user) return null;
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), owns(user)));
  return order ?? null;
}

/** A customer's orders and quote requests, newest first. */
export async function customerHistory(user: { id: string; email: string }) {
  const [orderRows, quoteRows] = await Promise.all([
    db
      .select({
        id: orders.id,
        reference: orders.reference,
        createdAt: orders.createdAt,
        status: orders.status,
        totalTtcMillimes: orders.totalTtcMillimes,
      })
      .from(orders)
      .where(and(owns(user), eq(orders.archived, false)))
      .orderBy(desc(orders.createdAt)),
    db
      .select({
        id: quoteRequests.id,
        reference: quoteRequests.reference,
        createdAt: quoteRequests.createdAt,
        status: quoteRequests.status,
        source: quoteRequests.source,
        product: products.schema,
        model: configModels.name,
      })
      .from(quoteRequests)
      .leftJoin(products, eq(products.id, quoteRequests.productId))
      .leftJoin(configModels, eq(configModels.id, quoteRequests.modelId))
      .where(
        and(
          or(eq(quoteRequests.email, user.email), eq(quoteRequests.customerId, user.id)),
          eq(quoteRequests.archived, false),
        ),
      )
      .orderBy(desc(quoteRequests.createdAt)),
  ]);
  return { orders: orderRows, quotes: quoteRows };
}
