import { createTranslator } from "next-intl";
import type { QuoteSource } from "@/db/schema";
import { localeDirection, type Locale } from "@/i18n/routing";
import ar from "@/messages/ar.json";
import fr from "@/messages/fr.json";
import { escapeHtml, type Email } from "../email";
import type { SummaryLine } from "../forms/summary";
import { formatDinars } from "../money";
import { formatPhone } from "../shop";

// The two emails of a new quote request (docs/SUR-MESURE.md §5): the customer's summary in their
// language, and the shop's notice (always French, like the back office) with a link to it.

const messages = { fr, ar };

type Line = Pick<SummaryLine, "label" | "value">;

export type QuoteEmailData = {
  reference: string;
  source: QuoteSource;
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  message: string | null;
  files: string[];
};

export function page(locale: Locale, body: string) {
  return `<!doctype html>
<html lang="${locale}" dir="${localeDirection[locale]}">
<body style="margin:0;padding:24px;background:#faf7f4;font-family:Arial,sans-serif;color:#1e1a21;line-height:1.6">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;padding:32px">
    <p style="margin:0 0 24px;font-weight:bold;font-size:20px;color:#6c1878">INK'OLORS</p>
${body}
  </div>
</body>
</html>`;
}

export function table(lines: Line[]) {
  const rows = lines
    .map(
      (line) =>
        `<tr><td style="padding:4px 16px 4px 0;color:#5c5560;vertical-align:top">${escapeHtml(line.label)}</td><td style="padding:4px 0;font-weight:bold">${escapeHtml(line.value)}</td></tr>`,
    )
    .join("");
  return `    <table style="border-collapse:collapse;font-size:15px;margin:8px 0 20px">${rows}</table>`;
}

export const paragraph = (text: string, style = "") =>
  `    <p style="${style}">${escapeHtml(text).replaceAll("\n", "<br>")}</p>`;
export const heading = (text: string) =>
  `    <p style="margin:24px 0 4px;font-weight:bold;font-size:16px">${escapeHtml(text)}</p>`;
export const button = (href: string, text: string) =>
  `    <p style="margin:28px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#6c1878;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:10px">${escapeHtml(text)}</a></p>`;

export function customerQuoteEmail(
  data: QuoteEmailData & { to: string; locale: Locale; subject: string; lines: Line[] },
  shop: { phones: string[]; whatsappUrl: string },
): Email {
  const t = createTranslator({
    locale: data.locale,
    messages: messages[data.locale],
    namespace: "Email.quote.customer",
  });
  const phones = shop.phones.map(formatPhone).join(" · ");
  // French puts a space before the colon, Arabic doesn't.
  const colon = data.locale === "fr" ? " : " : ": ";
  const text = [
    t("greeting", { name: data.name }),
    "",
    t("intro"),
    "",
    `${t("reference")}${colon}${data.reference}`,
    "",
    t("request"),
    data.subject,
    ...data.lines.map((line) => `- ${line.label}${colon}${line.value}`),
    ...(data.message ? ["", t("message"), data.message] : []),
    ...(data.files.length ? ["", t("files"), ...data.files.map((name) => `- ${name}`)] : []),
    "",
    `${t("whatsapp")}${colon}${shop.whatsappUrl}`,
    t("contact", { phones }),
    "",
    t("signature"),
  ].join("\n");

  return {
    to: data.to,
    subject: t("subject", { reference: data.reference }),
    text,
    html: page(
      data.locale,
      [
        paragraph(t("greeting", { name: data.name })),
        paragraph(t("intro")),
        `    <p style="margin:20px 0;padding:14px 18px;background:#f4ecf6;border-radius:10px">${escapeHtml(t("reference"))}<br><strong style="font-size:20px;color:#6c1878" dir="ltr">${escapeHtml(data.reference)}</strong></p>`,
        heading(t("request")),
        paragraph(data.subject, "margin:0;font-weight:bold"),
        table(data.lines),
        ...(data.message ? [heading(t("message")), paragraph(data.message)] : []),
        ...(data.files.length ? [heading(t("files")), paragraph(data.files.join("\n"))] : []),
        button(shop.whatsappUrl, t("whatsapp")),
        paragraph(t("contact", { phones }), "font-size:14px;color:#5c5560"),
        paragraph(t("signature")),
      ].join("\n"),
    ),
  };
}

export function shopQuoteEmail(
  data: QuoteEmailData & { to: string[]; subject: string; lines: Line[]; adminUrl: string },
): Email {
  const t = createTranslator({ locale: "fr", messages: fr, namespace: "Email.quote.shop" });
  const sources = createTranslator({ locale: "fr", messages: fr, namespace: "Quote.sources" });
  const customer: Line[] = [
    { label: "Nom", value: data.name },
    ...(data.company ? [{ label: "Société", value: data.company }] : []),
    { label: "Téléphone", value: formatPhone(data.phone) },
    ...(data.email ? [{ label: "E-mail", value: data.email }] : []),
  ];
  const subject = t("subject", { reference: data.reference, subject: data.subject });
  const text = [
    t("intro"),
    "",
    `${data.reference} · ${t("source")} : ${sources(data.source)}`,
    "",
    t("customer"),
    ...customer.map((line) => `- ${line.label} : ${line.value}`),
    "",
    t("request"),
    data.subject,
    ...data.lines.map((line) => `- ${line.label} : ${line.value}`),
    ...(data.message ? ["", t("message"), data.message] : []),
    ...(data.files.length ? ["", t("files"), ...data.files.map((name) => `- ${name}`)] : []),
    "",
    `${t("open")} : ${data.adminUrl}`,
  ].join("\n");

  return {
    to: data.to,
    subject,
    text,
    html: page(
      "fr",
      [
        paragraph(t("intro")),
        paragraph(
          `${data.reference} · ${t("source")} : ${sources(data.source)}`,
          "font-weight:bold",
        ),
        heading(t("customer")),
        table(customer),
        heading(t("request")),
        paragraph(data.subject, "margin:0;font-weight:bold"),
        table(data.lines),
        ...(data.message ? [heading(t("message")), paragraph(data.message)] : []),
        ...(data.files.length ? [heading(t("files")), paragraph(data.files.join("\n"))] : []),
        button(data.adminUrl, t("open")),
      ].join("\n"),
    ),
  };
}

/** The quote itself, sent from the back office: PDF attached, link to see and accept it. */
export function quoteSentEmail(
  data: {
    to: string;
    locale: Locale;
    name: string;
    reference: string;
    totalTtcMillimes: number;
    link: string;
    pdf: Uint8Array;
  },
  shop: { phones: string[] },
): Email {
  const t = createTranslator({
    locale: data.locale,
    messages: messages[data.locale],
    namespace: "Email.quoteSent",
  });
  const total = formatDinars(data.totalTtcMillimes);
  const phones = shop.phones.map(formatPhone).join(" · ");
  const body = t("body", { reference: data.reference, total });
  // The PDF is in French: Arabic emails say so.
  const language = data.locale === "fr" ? [] : [t("pdfLanguage")];
  const colon = data.locale === "fr" ? " : " : ": ";
  return {
    to: data.to,
    subject: t("subject", { reference: data.reference }),
    text: [
      t("greeting", { name: data.name }),
      "",
      body,
      ...language,
      "",
      `${t("button")}${colon}${data.link}`,
      "",
      t("contact", { phones }),
      "",
      t("signature"),
    ].join("\n"),
    html: page(
      data.locale,
      [
        paragraph(t("greeting", { name: data.name })),
        paragraph(body),
        ...language.map((line) => paragraph(line, "font-size:14px;color:#5c5560")),
        button(data.link, t("button")),
        paragraph(t("contact", { phones }), "font-size:14px;color:#5c5560"),
        paragraph(t("signature")),
      ].join("\n"),
    ),
    attachments: [{ filename: `Devis-${data.reference}.pdf`, content: data.pdf }],
  };
}

/** To the shop when a customer accepts a quote online. */
export function quoteAcceptedEmail(data: {
  to: string[];
  name: string;
  reference: string;
  totalTtcMillimes: number;
  adminUrl: string;
}): Email {
  const t = createTranslator({ locale: "fr", messages: fr, namespace: "Email.quoteAccepted" });
  const body = t("body", {
    name: data.name,
    reference: data.reference,
    total: formatDinars(data.totalTtcMillimes),
  });
  return {
    to: data.to,
    subject: t("subject", { reference: data.reference }),
    text: [body, "", `${t("open")} : ${data.adminUrl}`].join("\n"),
    html: page("fr", [paragraph(body), button(data.adminUrl, t("open"))].join("\n")),
  };
}
