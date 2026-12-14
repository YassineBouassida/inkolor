"use server";

import { createTranslator } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { getFormCatalog, getProduct } from "@/lib/catalog";
import type { Catalog, Product } from "@/lib/forms/definition";
import { buildZodSchema, formFields, type FormValues } from "@/lib/forms/engine";
import { configurationSummary } from "@/lib/forms/summary";
import { localized } from "@/lib/localized";
import { price } from "@/lib/pricing/price";
import { getPriceTable } from "@/lib/pricing/tables";
import {
  checkContact,
  messages,
  store,
  uploadIds,
  type ContactInput,
  type QuoteResult,
} from "./submit";
import { summaryWords } from "./words";

export type { ContactField, ContactInput, QuoteResult } from "./submit";

// Public quote forms (docs/PLAN.md P1.10): a product's form (or the generic custom-job form,
// `projet-sur-mesure`) and the contact form. Everything is checked again here; the browser's
// values are never trusted. Bots: a honeypot field and a limit per IP (lib/quotes/submit.ts).

function summary(product: Product, catalog: Catalog, values: FormValues, locale: Locale) {
  return configurationSummary(product, catalog, values, locale, summaryWords(locale));
}

/** A product form, once configured: `values` are checked against the product as stored now. */
export async function submitProductQuote(input: {
  slug: string;
  values: unknown;
  artwork: string[];
  contact: ContactInput;
}): Promise<QuoteResult> {
  const checked = await checkContact(input.contact);
  if (!checked.ok) return checked.result;
  const [found, catalog] = await Promise.all([getProduct(String(input.slug)), getFormCatalog()]);
  if (!found) return { ok: false, error: "configuration" };
  const { product } = found;
  const parsed = buildZodSchema(product, catalog).safeParse(input.values);
  const artwork = uploadIds.safeParse(input.artwork);
  if (!parsed.success || !artwork.success) return { ok: false, error: "configuration" };
  const values = parsed.data as FormValues;
  // The indicative total, from the shop's prices as they are now (null: "Sur devis").
  const table = await getPriceTable(found.id);
  const priced = price(product, catalog, values, table.rows, table.vatBasisPoints);

  const fields = formFields(product, catalog);
  const attached = fields.flatMap((field) =>
    field.type === "file" ? ((values[field.key] as string[] | undefined) ?? []) : [],
  );
  // A quantity field, or a plain number called "quantity" (the custom-job form).
  const quantityField =
    fields.find((field) => field.type === "quantity") ??
    fields.find((field) => field.key === "quantity");
  const quantity = quantityField ? values[quantityField.key] : undefined;
  // The customer's own words: the custom-job description, or the notes every form has.
  const notes = [values.description, values.notes]
    .filter((text): text is string => typeof text === "string" && text.trim() !== "")
    .map((text) => text.trim())
    .join("\n\n");

  return store(checked, {
    source: product.slug === "projet-sur-mesure" ? "custom" : "product",
    productId: found.id,
    modelVersion: found.version,
    config: { product: product.slug, values },
    quantity: typeof quantity === "number" ? quantity : null,
    indicativeTotalMillimes: priced.kind === "price" ? priced.totalTtc : null,
    message: notes || null,
    uploadIds: [...artwork.data, ...attached],
    subject: { fr: localized(product.name, "fr"), ar: localized(product.name, "ar") },
    lines: {
      fr: summary(product, catalog, values, "fr"),
      ar: summary(product, catalog, values, "ar"),
    },
  });
}

/** The contact form: a product (or "autre") and a message, with an optional file. */
export async function submitContactRequest(input: {
  product: string;
  message: string;
  files: string[];
  contact: ContactInput;
}): Promise<QuoteResult> {
  const message = String(input.message ?? "").trim();
  const checked = await checkContact(
    input.contact,
    message.length < 3 || message.length > 5000 ? ["message"] : [],
  );
  if (!checked.ok) return checked.result;
  const files = uploadIds.safeParse(input.files);
  if (!files.success) return { ok: false, error: "server" };

  const slug = String(input.product ?? "");
  const found = slug && slug !== "autre" ? await getProduct(slug) : null;
  const label = (locale: Locale) => {
    const t = createTranslator({ locale, messages: messages[locale] });
    return {
      subject: found
        ? localized(found.product.name, locale)
        : slug === "autre"
          ? t("Quote.otherProduct")
          : t("Quote.contactSubject"),
      product: t("Home.contact.form.product"),
    };
  };
  const lines = (locale: Locale) =>
    slug ? [{ label: label(locale).product, value: label(locale).subject }] : [];

  return store(checked, {
    source: "contact",
    productId: found?.id ?? null,
    modelVersion: found?.version ?? null,
    config: { product: found ? slug : slug === "autre" ? "autre" : null },
    quantity: null,
    message,
    uploadIds: files.data,
    subject: { fr: label("fr").subject, ar: label("ar").subject },
    lines: { fr: lines("fr"), ar: lines("ar") },
  });
}
