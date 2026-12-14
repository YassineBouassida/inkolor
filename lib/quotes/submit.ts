import { headers } from "next/headers";
import { after } from "next/server";
import { createTranslator } from "next-intl";
import * as z from "zod";
import type { QuoteSource } from "@/db/schema";
import { routing, type Locale } from "@/i18n/routing";
import ar from "@/messages/ar.json";
import fr from "@/messages/fr.json";
import { auth } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { normalizePhone, whatsappHref } from "@/lib/shop";
import { getSiteData } from "@/lib/site-data";
import { siteUrl } from "@/lib/site-url";
import { createQuoteRequest, quoteRecipients } from "./create";
import { customerQuoteEmail, shopQuoteEmail } from "./emails";

// The steps every public quote form shares (docs/PLAN.md P1.10, P2.7): the contact checks
// (honeypot, limit per IP, fields), then storing the request and telling the customer and the
// shop. The server actions (actions.ts, configurator-actions.ts) check their own part first.

export const messages = { fr, ar };
const limiter = createRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
export const uploadIds = z.array(z.uuid()).max(20);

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

export type Checked =
  | { ok: false; result: QuoteResult }
  | {
      ok: true;
      contact: { name: string; phone: string; email: string | null; company: string | null };
      locale: Locale;
    };

/** Honeypot, rate limit and contact fields, shared by every form. */
export async function checkContact(raw: unknown, extra: ContactField[] = []): Promise<Checked> {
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

export type SummaryRow = { label: string; value: string };

export type Request = {
  source: QuoteSource;
  productId?: number | null;
  modelId?: string | null;
  modelVersion: number | null;
  config: Record<string, unknown> | null;
  quantity: number | null;
  /** TTC, from the server's own price; null = "Sur devis". */
  indicativeTotalMillimes?: number | null;
  city?: string | null;
  address?: string | null;
  message: string | null;
  uploadIds: string[];
  /** What was asked for, and its details, in each language. */
  subject: Record<Locale, string>;
  lines: Record<Locale, SummaryRow[]>;
  /**
   * Files the server makes from the request once it exists (a box's dieline): their names join
   * the emails. A failure here is logged, never loses the request.
   */
  attach?: (quote: { id: number; reference: string }) => Promise<string[]>;
};

export async function store(
  checked: Extract<Checked, { ok: true }>,
  request: Request,
): Promise<QuoteResult> {
  const { contact, locale } = checked;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const created = await createQuoteRequest({
      source: request.source,
      productId: request.productId ?? null,
      modelId: request.modelId ?? null,
      modelVersion: request.modelVersion,
      config: request.config,
      quantity: request.quantity,
      indicativeTotalMillimes: request.indicativeTotalMillimes ?? null,
      city: request.city ?? null,
      address: request.address ?? null,
      message: request.message,
      ...contact,
      locale,
      customerId: session?.user.id ?? null,
      uploadIds: request.uploadIds,
    });
    const { id, reference } = created;
    let files = created.files;
    if (request.attach) {
      try {
        files = [...files, ...(await request.attach({ id, reference }))];
      } catch (error) {
        console.error(`Quote ${reference}: the server's files were not made.`, error);
      }
    }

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
