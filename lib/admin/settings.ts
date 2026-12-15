import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

// Settings the back office reads and writes (table `settings`, one JSON value per key).

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, key));
  return row?.value as T | undefined;
}

/** Placeholder shown wherever the shop hasn't given the text yet (like the site's "[À confirmer]"). */
export const toConfirm = "[À confirmer par l'atelier]";

export type QuoteTexts = {
  validityDays: number;
  delays: string;
  payment: string;
  conditions: string;
  /** Legal details under the PDF: matricule fiscal, RIB… */
  footer: string;
};

/** Texts of the quote PDF, edited in Paramètres (setting `quote.texts`). */
export async function quoteTexts(): Promise<QuoteTexts> {
  const stored = (await getSetting<Partial<QuoteTexts>>("quote.texts")) ?? {};
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : toConfirm);
  return {
    validityDays:
      typeof stored.validityDays === "number" && stored.validityDays > 0 ? stored.validityDays : 30,
    delays: text(stored.delays),
    payment: text(stored.payment),
    conditions: text(stored.conditions),
    footer: text(stored.footer),
  };
}

export type OrderSettings = {
  /** Deposit asked for before production, in basis points (5000 = 50 %); null: none. */
  depositBasisPoints: number | null;
  /** Bank details for a transfer (RIB, bank, account name); null until the shop gives them. */
  transfer: string | null;
  /** Where to send a D17 payment; null until the shop gives it. */
  d17: string | null;
};

/**
 * Payment settings of the checkout, edited in Paramètres (setting `orders.payment`). Texts the
 * shop hasn't given are null: the site shows its own "[à confirmer]" in the visitor's language.
 */
export async function orderSettings(): Promise<OrderSettings> {
  const stored = (await getSetting<Partial<OrderSettings>>("orders.payment")) ?? {};
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
  const deposit = stored.depositBasisPoints;
  return {
    depositBasisPoints:
      typeof deposit === "number" && deposit > 0 && deposit <= 10_000 ? deposit : null,
    transfer: text(stored.transfer),
    d17: text(stored.d17),
  };
}

/** VAT in basis points (1900 = 19 %), set in Paramètres; 19 % until then. */
export async function vatBasisPoints() {
  const value = await getSetting<number>("vatRateBasisPoints");
  return typeof value === "number" && value >= 0 ? value : 1900;
}
