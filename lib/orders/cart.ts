import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import * as z from "zod";
import { db } from "@/db";
import { cartItems, products, uploads } from "@/db/schema";
import { getFormCatalog } from "@/lib/catalog";
import { productSchema, type Catalog, type Localized, type Product } from "@/lib/forms/definition";
import { buildZodSchema, formFields, type FormValues } from "@/lib/forms/engine";
import { configurationSummary, type SummaryLine } from "@/lib/forms/summary";
import { price } from "@/lib/pricing/price";
import { getPriceTable } from "@/lib/pricing/tables";
import { summaryWords } from "@/lib/quotes/words";

// The cart (docs/PLAN.md P3.3): rows in `cart_items`, found by a random id in an httpOnly
// cookie. It holds choices, never prices: every time it's shown or ordered, each line is checked
// against the product as it is now and priced from the shop's table. A line that can't be
// priced any more ("Sur devis", product changed or hidden) blocks the order until it's removed.

export const cartCookie = "ink_cart";
/** The number of lines, readable by the header's cart link (not a secret). */
export const cartCountCookie = "ink_cart_n";
export const cartDays = 30;
export const maxCartItems = 20;

const cookieOptions = {
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  maxAge: cartDays * 24 * 60 * 60,
};

/** The visitor's cart id, if they have one. */
export async function currentCartId() {
  const value = (await cookies()).get(cartCookie)?.value;
  return value && z.uuid().safeParse(value).success ? value : null;
}

/** For server actions: the cart id, made (and set as a cookie) on the first item. */
export async function ensureCartId() {
  const existing = await currentCartId();
  if (existing) return existing;
  const id = crypto.randomUUID();
  (await cookies()).set(cartCookie, id, { ...cookieOptions, httpOnly: true });
  return id;
}

/** For server actions: keeps the header's count in step. */
export async function setCartCount(count: number) {
  const jar = await cookies();
  if (count > 0) jar.set(cartCountCookie, String(count), { ...cookieOptions, httpOnly: false });
  else jar.delete(cartCountCookie);
}

export type CartProblem = "quote" | "changed" | "unavailable";

export type CartLine = {
  id: number;
  productId: number;
  slug: string;
  name: Localized;
  /** The product as it is now (its version is the one ordered). */
  product: Product | null;
  version: number;
  values: FormValues;
  summary: { fr: SummaryLine[]; ar: SummaryLine[] };
  files: { id: string; name: string }[];
  /** Ordered again: the shop reuses this order's files. */
  reorderOf: string | null;
  quantity: number;
  /** Null when the line can't be ordered (see `problem`). */
  price: { totalHt: number; vat: number; totalTtc: number; unitTtc: number } | null;
  problem: CartProblem | null;
};

export type Cart = {
  lines: CartLine[];
  /** Of the lines that can be ordered; TTC is the sum of the lines, as shown on them. */
  totals: { ht: number; vat: number; ttc: number };
  vatBasisPoints: number;
  /** Every line can be ordered (and there is at least one). */
  ready: boolean;
};

function summaries(product: Product, catalog: Catalog, values: FormValues) {
  return {
    fr: configurationSummary(product, catalog, values, "fr", summaryWords("fr")),
    ar: configurationSummary(product, catalog, values, "ar", summaryWords("ar")),
  };
}

/** A product's quantity, as the pricing engine reads it. */
export function quantityOf(product: Product, catalog: Catalog, values: FormValues) {
  const field = formFields(product, catalog).find((candidate) => candidate.type === "quantity");
  const quantity = field ? Number(values[field.key]) : 1;
  return Number.isInteger(quantity) && quantity > 0 ? quantity : 1;
}

export async function loadCart(cartId: string | null): Promise<Cart> {
  const empty: Cart = {
    lines: [],
    totals: { ht: 0, vat: 0, ttc: 0 },
    vatBasisPoints: 1900,
    ready: false,
  };
  if (!cartId) return empty;
  const rows = await db
    .select({
      id: cartItems.id,
      productId: cartItems.productId,
      productVersion: cartItems.productVersion,
      values: cartItems.values,
      artwork: cartItems.artwork,
      reorderOf: cartItems.reorderOf,
      slug: products.slug,
      enabled: products.enabled,
      version: products.version,
      schema: products.schema,
    })
    .from(cartItems)
    .innerJoin(products, eq(products.id, cartItems.productId))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.id));
  if (rows.length === 0) return empty;

  const catalog = await getFormCatalog();
  const fileIds = rows.flatMap((row) => row.artwork);
  const files =
    fileIds.length > 0
      ? await db
          .select({ id: uploads.id, name: uploads.originalName })
          .from(uploads)
          .where(
            and(
              inArray(uploads.id, fileIds),
              eq(uploads.status, "uploaded"),
              isNull(uploads.quoteRequestId),
              isNull(uploads.orderId),
            ),
          )
      : [];

  let vatBasisPoints = empty.vatBasisPoints;
  const lines: CartLine[] = [];
  for (const row of rows) {
    const parsed = productSchema.safeParse(row.schema);
    const product = parsed.success ? parsed.data : null;
    const base = {
      id: row.id,
      productId: row.productId,
      slug: row.slug,
      name: row.schema.name,
      product,
      version: row.version,
      files: row.artwork.flatMap((id) => files.filter((file) => file.id === id)),
      reorderOf: row.reorderOf,
    };
    if (!product || !row.enabled) {
      lines.push({
        ...base,
        values: row.values,
        summary: { fr: [], ar: [] },
        quantity: 1,
        price: null,
        problem: "unavailable",
      });
      continue;
    }
    // Checked against the product as it is now: an option removed since makes the line invalid.
    const checked = buildZodSchema(product, catalog).safeParse(row.values);
    const values = (checked.success ? checked.data : row.values) as FormValues;
    const summary = checked.success ? summaries(product, catalog, values) : { fr: [], ar: [] };
    const quantity = quantityOf(product, catalog, values);
    if (!checked.success) {
      lines.push({ ...base, values, summary, quantity, price: null, problem: "changed" });
      continue;
    }
    const table = await getPriceTable(row.productId);
    vatBasisPoints = table.vatBasisPoints;
    const priced = price(product, catalog, values, table.rows, table.vatBasisPoints);
    lines.push({
      ...base,
      values,
      summary,
      quantity,
      price:
        priced.kind === "price"
          ? {
              totalHt: priced.totalHt,
              vat: priced.vat,
              totalTtc: priced.totalTtc,
              unitTtc: priced.unitTtc,
            }
          : null,
      problem: priced.kind === "price" ? null : "quote",
    });
  }

  const totals = { ht: 0, vat: 0, ttc: 0 };
  for (const line of lines) {
    if (!line.price) continue;
    totals.ht += line.price.totalHt;
    totals.vat += line.price.vat;
    totals.ttc += line.price.totalTtc;
  }
  return {
    lines,
    totals,
    vatBasisPoints,
    ready: lines.length > 0 && lines.every((line) => line.problem === null),
  };
}
