import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders, quoteLines, quoteRequests } from "@/db/schema";
import { vatBasisPoints } from "@/lib/admin/settings";
import { localized } from "@/lib/localized";
import { verifyQuoteLink } from "@/lib/quotes/link";
import { currentCartId, loadCart } from "./cart";
import type { NewOrderItem } from "./create";

// What an order is made of (docs/PLAN.md P3.3): the cart's lines, priced now, or an accepted
// quote's lines, through its signed link. Shared by the checkout page and placeOrder; a plain
// module, not server actions, so the browser can't call them.

export type OrderSource =
  { kind: "cart" } | { kind: "quote"; id: number; expires: string; signature: string };

export type Lines = {
  items: NewOrderItem[];
  vatOn: "lines" | "sum";
  vatBasisPoints: number;
  uploadIds: string[];
  cart: { id: string; itemIds: number[] } | null;
  quoteRequestId: number | null;
  /** The accepted quote an order is made from. */
  quote: typeof quoteRequests.$inferSelect | null;
};

export async function cartLines(): Promise<Lines | "empty" | "unavailable"> {
  const cartId = await currentCartId();
  const cart = await loadCart(cartId);
  if (!cartId || cart.lines.length === 0) return "empty";
  if (!cart.ready) return "unavailable";
  return {
    items: cart.lines.map((line) => ({
      productId: line.productId,
      productVersion: line.version,
      // The product as it was ordered: editing it later never changes this order.
      config: {
        product: line.slug,
        name: line.name,
        values: line.values,
        schema: line.product,
        ...(line.reorderOf ? { reorderOf: line.reorderOf } : {}),
      },
      designation: localized(line.name, "fr"),
      summary: {
        fr: line.summary.fr.map(({ label, value }) => ({ label, value })),
        ar: line.summary.ar.map(({ label, value }) => ({ label, value })),
      },
      quantity: line.quantity,
      totalHtMillimes: line.price!.totalHt,
    })),
    vatOn: "lines",
    vatBasisPoints: cart.vatBasisPoints,
    uploadIds: cart.lines.flatMap((line) => line.files.map((file) => file.id)),
    cart: { id: cartId, itemIds: cart.lines.map((line) => line.id) },
    quoteRequestId: null,
    quote: null,
  };
}

/** An accepted quote's lines, through its signed link; once only. */
export async function quoteOrderLines(
  source: Extract<OrderSource, { kind: "quote" }>,
): Promise<Lines | "unavailable"> {
  if (!Number.isInteger(source.id) || !verifyQuoteLink(String(source.id), source)) {
    return "unavailable";
  }
  const [quote] = await db.select().from(quoteRequests).where(eq(quoteRequests.id, source.id));
  if (!quote || quote.status !== "accepted" || quote.archived) return "unavailable";
  const [existing] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.quoteRequestId, quote.id));
  if (existing) return "unavailable";
  const lines = await db
    .select()
    .from(quoteLines)
    .where(eq(quoteLines.quoteRequestId, quote.id))
    .orderBy(asc(quoteLines.position));
  if (lines.length === 0) return "unavailable";
  return {
    quote,
    items: lines.map((line) => ({
      productId: quote.productId,
      productVersion: quote.modelVersion,
      config: { quote: quote.reference, unitPriceMillimes: line.unitPriceMillimes },
      designation: line.designation,
      summary: { fr: [], ar: [] },
      quantity: line.quantity,
      totalHtMillimes: line.quantity * line.unitPriceMillimes,
    })),
    vatOn: "sum",
    vatBasisPoints: await vatBasisPoints(),
    uploadIds: [],
    cart: null,
    quoteRequestId: quote.id,
  };
}
