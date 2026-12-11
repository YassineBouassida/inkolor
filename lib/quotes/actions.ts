"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { createTranslator } from "next-intl";
import * as z from "zod";
import type { QuoteSource } from "@/db/schema";
import { routing, type Locale } from "@/i18n/routing";
import ar from "@/messages/ar.json";
import fr from "@/messages/fr.json";
import { auth } from "@/lib/auth";
import { getFormCatalog, getProduct } from "@/lib/catalog";
import { sendEmail } from "@/lib/email";
import type { Catalog, Product } from "@/lib/forms/definition";
import { buildZodSchema, formFields, type FormValues } from "@/lib/forms/engine";
import { configurationSummary, type SummaryLine } from "@/lib/forms/summary";
import { localized } from "@/lib/localized";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { normalizePhone, whatsappHref } from "@/lib/shop";
import { getSiteData } from "@/lib/site-data";
import { siteUrl } from "@/lib/site-url";
import { createQuoteRequest, quoteRecipients } from "./create";
import { customerQuoteEmail, shopQuoteEmail } from "./emails";

// Public quote forms (docs/PLAN.md P1.10): a product's form (or the generic custom-job form,
// `projet-sur-mesure`) and the contact form. Everything is checked again here; the browser's
// values are never trusted. Bots: a honeypot field and a limit per IP.

const messages = { fr, ar };
const limiter = createRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
const uploadIds = z.array(z.uuid()).max(20);

const contactInput = z.object({
  name: z.string().max(500),
  phone: z.string().max(100),
  email: z.string().max(500),
  company: z.string().max(500).default(""),
  /** Honeypot: hidden from people, filled in by bots. */
  website: z.string().max(500).default(""),
  locale: z.enum(routing.locales),
});

export type ContactInput = z.input<typeof contactInput>;
export type ContactField = "name" | "phone" | "email" | "message";
export type QuoteResult =
  | { ok: true; reference: string; whatsappUrl: string; email: string | null }
  | { ok: false; error: "invalid"; fields: ContactField[] }
  | { ok: false; error: "configuration" | "rateLimited" | "server" };

type Checked =
  | { ok: false; result: QuoteResult }
  | {
      ok: true;
      contact: { name: string; phone: string; email: string | null; company: string | null };
      locale: Locale;
    };

/** Honeypot, rate limit and contact fields, shared by both forms. */
async function checkContact(raw: unknown, extra: ContactField[] = []): Promise<Checked> {
  const parsed = contactInput.safeParse(raw);
  if (!parsed.success) return { ok: false, result: { ok: false, error: "server" } };
  const input = parsed.data;
  // A bot filled the hidden field: answer like a success, store nothing.
  if (input.website.trim() !== "") {
    return { ok: false, result: { ok: true, reference: "", whatsappUrl: "", email: null } };
  }
  // Off for the e2e server, like the login limit: its tests send many requests from one IP.
  if (process.env.E2E !== "1" && !limiter.take(clientIp(await headers()))) {
    return { ok: false, result: { ok: false, error: "rateLimited" } };
  }

  const fields: ContactField[] = [...extra];
  const name = input.name.trim();
  if (name.length < 2 || name.length > 150) fields.push("name");
  const phone = normalizePhone(input.phone);
  if (!phone) fields.push("phone");
  const email = input.email.trim();
  if (email && (email.length > 255 || !z.email().safeParse(email).success)) fields.push("email");
  if (fields.length > 0 || !phone)
    return { ok: false, result: { ok: false, error: "invalid", fields } };

  return {
    ok: true,
    contact: {
      name,
      phone,
      email: email || null,
      company: input.company.trim().slice(0, 150) || null,
    },
    locale: input.locale,
  };
}

function summary(product: Product, catalog: Catalog, values: FormValues, locale: Locale) {
  const t = createTranslator({ locale, messages: messages[locale] });
  return configurationSummary(product, catalog, values, locale, {
    yes: t("Product.words.yes"),
    no: t("Product.words.no"),
    files: (count) => t("Product.words.files", { count }),
    units: {
      mm: t("ProductForm.units.mm"),
      cm: t("ProductForm.units.cm"),
      pieces: t("ProductForm.units.pieces"),
    },
  });
}

type Request = {
  source: QuoteSource;
  productId: number | null;
  modelVersion: number | null;
  config: Record<string, unknown> | null;
  quantity: number | null;
  message: string | null;
  uploadIds: string[];
  /** What was asked for, and its details, in each language. */
  subject: Record<Locale, string>;
  lines: Record<Locale, Pick<SummaryLine, "label" | "value">[]>;
};

async function store(
  checked: Extract<Checked, { ok: true }>,
  request: Request,
): Promise<QuoteResult> {
  const { contact, locale } = checked;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const { id, reference, files } = await createQuoteRequest({
      source: request.source,
      productId: request.productId,
      modelVersion: request.modelVersion,
      config: request.config,
      quantity: request.quantity,
      message: request.message,
      ...contact,
      locale,
      customerId: session?.user.id ?? null,
      uploadIds: request.uploadIds,
    });

    const t = createTranslator({ locale, messages: messages[locale], namespace: "Quote" });
    const { contact: shop } = await getSiteData();
    const text = [
      t("whatsappIntro", { reference, subject: request.subject[locale] }),
      ...request.lines[locale].map((line) => t("whatsappLine", line)),
      ...(files.length > 0
        ? [t("whatsappLine", { label: t("artwork"), value: files.join(", ") })]
        : []),
    ].join("\n");
    const whatsappUrl = whatsappHref(shop.whatsapp, text);

    // After the answer: a failed email must not lose the request, which is already stored.
    after(async () => {
      const data = {
        reference,
        source: request.source,
        ...contact,
        message: request.message,
        files,
      };
      try {
        if (contact.email) {
          await sendEmail(
            customerQuoteEmail(
              {
                ...data,
                to: contact.email,
                locale,
                subject: request.subject[locale],
                lines: request.lines[locale],
              },
              { phones: shop.phones, whatsappUrl },
            ),
          );
        }
      } catch (error) {
        console.error(`Quote ${reference}: the customer email failed.`, error);
      }
      try {
        const to = await quoteRecipients();
        if (to.length === 0) {
          console.warn(`Quote ${reference}: nobody to notify (no admin, no recipients setting).`);
          return;
        }
        await sendEmail(
          shopQuoteEmail({
            ...data,
            to,
            subject: request.subject.fr,
            lines: request.lines.fr,
            adminUrl: `${siteUrl}/admin/devis/${id}`,
          }),
        );
      } catch (error) {
        console.error(`Quote ${reference}: the shop email failed.`, error);
      }
    });

    return { ok: true, reference, whatsappUrl, email: contact.email };
  } catch (error) {
    console.error("Quote request not stored:", error);
    return { ok: false, error: "server" };
  }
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
