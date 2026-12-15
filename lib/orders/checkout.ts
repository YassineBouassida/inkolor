import * as z from "zod";
import { fulfilments, paymentMethods, type Fulfilment, type PaymentMethod } from "@/db/schema";

// The checkout's own fields and sums (docs/PLAN.md P3.3), pure so they're unit-tested: the
// contact itself is checked like every quote form's (lib/quotes/submit.ts).

export type CheckoutField = "name" | "phone" | "email" | "taxId" | "city" | "address" | "message";

export const detailsInput = z.object({
  fulfilment: z.enum(fulfilments),
  city: z.string().max(500).default(""),
  address: z.string().max(2000).default(""),
  payment: z.enum(paymentMethods),
  taxId: z.string().max(100).default(""),
  message: z.string().max(5000).default(""),
  /** The payment proof (bank transfer or D17), if sent now. */
  proof: z.uuid().nullable().default(null),
});

export type Details = {
  fulfilment: Fulfilment;
  city: string | null;
  address: string | null;
  payment: PaymentMethod;
  taxId: string | null;
  message: string | null;
  proof: string | null;
};

/** The checkout's fields, cleaned, or the ones to fix. */
export function checkDetails(
  input: z.infer<typeof detailsInput>,
): { ok: true; details: Details } | { ok: false; fields: CheckoutField[] } {
  const fields: CheckoutField[] = [];
  const delivery = input.fulfilment === "delivery";
  const city = input.city.trim();
  const address = input.address.trim();
  if (delivery && (city.length < 2 || city.length > 100)) fields.push("city");
  if (delivery && (address.length < 5 || address.length > 500)) fields.push("address");
  // A Tunisian matricule fiscal is like "1234567A/M/000": letters, digits, slashes.
  const taxId = input.taxId.trim().toUpperCase().replace(/\s+/g, " ");
  if (taxId && !/^[A-Z0-9][A-Z0-9 /.-]{3,29}$/.test(taxId)) fields.push("taxId");
  const message = input.message.trim();
  if (message.length > 2000) fields.push("message");
  if (fields.length > 0) return { ok: false, fields };
  return {
    ok: true,
    details: {
      fulfilment: input.fulfilment,
      city: delivery ? city : null,
      address: delivery ? address : null,
      payment: input.payment,
      taxId: taxId || null,
      message: message || null,
      // Only a transfer or D17 has a proof.
      proof: input.payment === "cash" ? null : input.proof,
    },
  };
}

const percentOf = (millimes: number, basisPoints: number) =>
  Math.round((millimes * basisPoints) / 10000);

/**
 * An order's totals. Cart lines carry their own VAT (the TTC shown on each line adds up to the
 * total); a quote's VAT is on its sum, as on the quote the customer accepted.
 */
export function orderTotals(
  lines: { totalHt: number }[],
  vatBasisPoints: number,
  vatOn: "lines" | "sum",
) {
  const ht = lines.reduce((sum, line) => sum + line.totalHt, 0);
  const vat =
    vatOn === "lines"
      ? lines.reduce((sum, line) => sum + percentOf(line.totalHt, vatBasisPoints), 0)
      : percentOf(ht, vatBasisPoints);
  return { ht, vat, ttc: ht + vat };
}

/** The deposit asked for, rounded to the millime; null without a deposit setting. */
export function depositOf(totalTtc: number, depositBasisPoints: number | null) {
  return depositBasisPoints ? percentOf(totalTtc, depositBasisPoints) : null;
}
