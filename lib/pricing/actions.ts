"use server";

import { getFormCatalog, getProduct } from "@/lib/catalog";
import { buildZodSchema, type FormValues } from "@/lib/forms/engine";
import { price } from "./price";
import { getPriceTable } from "./tables";

// The live price of a product form (docs/PRODUCT-FORMS.md §2, the price box): the choices are
// checked with the product's own schema, then priced from the shop's table. TTC; null when the
// configuration is "Sur devis" (or not valid yet).

export async function productPrice(
  slug: string,
  values: unknown,
): Promise<{ unitMillimes: number; totalMillimes: number } | null> {
  const [found, catalog] = await Promise.all([getProduct(String(slug)), getFormCatalog()]);
  if (!found || found.product.pricing.mode === "quote") return null;
  const parsed = buildZodSchema(found.product, catalog).safeParse(values);
  if (!parsed.success) return null;
  const table = await getPriceTable(found.id);
  const result = price(
    found.product,
    catalog,
    parsed.data as FormValues,
    table.rows,
    table.vatBasisPoints,
  );
  return result.kind === "price"
    ? { unitMillimes: result.unitTtc, totalMillimes: result.totalTtc }
    : null;
}
