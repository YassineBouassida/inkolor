import { eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { productPrices, settings } from "@/db/schema";
import type { PriceRow } from "./price";

// A product's price table and the VAT rate, for the pricing engine (lib/pricing/price.ts).
// Cached: code that changes prices or the VAT must call updateTag / revalidateTag("prices").

export async function getPriceTable(productId: number) {
  "use cache";
  cacheTag("prices");
  cacheLife("days");

  const [rows, [vat]] = await Promise.all([
    db
      .select({
        kind: productPrices.kind,
        combo: productPrices.combo,
        quantity: productPrices.quantity,
        unit: productPrices.unit,
        amount: productPrices.amount,
      })
      .from(productPrices)
      .where(eq(productPrices.productId, productId)),
    db.select().from(settings).where(eq(settings.key, "vatRateBasisPoints")),
  ]);
  const basisPoints =
    typeof vat?.value === "number" && vat.value >= 0 ? (vat.value as number) : 1900;
  return { rows: rows as PriceRow[], vatBasisPoints: basisPoints };
}
