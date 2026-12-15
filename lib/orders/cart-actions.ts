"use server";

import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { cartItems, uploads } from "@/db/schema";
import { getFormCatalog, getProduct } from "@/lib/catalog";
import { buildZodSchema, type FormValues } from "@/lib/forms/engine";
import { price } from "@/lib/pricing/price";
import { getPriceTable } from "@/lib/pricing/tables";
import { uploadIds } from "@/lib/quotes/submit";
import { currentCartId, ensureCartId, maxCartItems, setCartCount } from "./cart";

// "Ajouter au panier" and "Retirer" (docs/PLAN.md P3.3). Only a line the server can price goes
// in: a configuration "Sur devis" stays a quote request.

export type CartResult =
  { ok: true; count: number } | { ok: false; error: "configuration" | "quote" | "full" | "server" };

async function countOf(cartId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(cartItems)
    .where(eq(cartItems.cartId, cartId));
  return Number(row?.value ?? 0);
}

export async function addToCart(input: {
  slug: string;
  values: unknown;
  artwork: string[];
}): Promise<CartResult> {
  const [found, catalog] = await Promise.all([getProduct(String(input.slug)), getFormCatalog()]);
  if (!found) return { ok: false, error: "configuration" };
  const parsed = buildZodSchema(found.product, catalog).safeParse(input.values);
  const artwork = uploadIds.safeParse(input.artwork);
  if (!parsed.success || !artwork.success) return { ok: false, error: "configuration" };
  const values = parsed.data as FormValues;
  const table = await getPriceTable(found.id);
  if (price(found.product, catalog, values, table.rows, table.vatBasisPoints).kind !== "price") {
    return { ok: false, error: "quote" };
  }
  // Only files that were really uploaded and aren't some request's or order's already.
  const files =
    artwork.data.length > 0
      ? await db
          .select({ id: uploads.id })
          .from(uploads)
          .where(
            and(
              inArray(uploads.id, artwork.data),
              eq(uploads.status, "uploaded"),
              isNull(uploads.quoteRequestId),
              isNull(uploads.orderId),
            ),
          )
      : [];

  try {
    const cartId = await ensureCartId();
    const before = await countOf(cartId);
    if (before >= maxCartItems) return { ok: false, error: "full" };
    await db.insert(cartItems).values({
      cartId,
      productId: found.id,
      productVersion: found.version,
      values,
      artwork: artwork.data.filter((id) => files.some((file) => file.id === id)),
    });
    await setCartCount(before + 1);
    return { ok: true, count: before + 1 };
  } catch (error) {
    console.error("Cart: the item was not added.", error);
    return { ok: false, error: "server" };
  }
}

export async function removeFromCart(itemId: number): Promise<CartResult> {
  const cartId = await currentCartId();
  if (!cartId || !Number.isInteger(itemId)) return { ok: false, error: "server" };
  await db.delete(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)));
  const left = await countOf(cartId);
  await setCartCount(left);
  return { ok: true, count: left };
}
