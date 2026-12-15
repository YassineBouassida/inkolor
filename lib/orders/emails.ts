import { createTranslator } from "next-intl";
import type { Fulfilment, OrderLine, PaymentMethod } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import ar from "@/messages/ar.json";
import fr from "@/messages/fr.json";
import { escapeHtml, type Email } from "../email";
import { formatDinars } from "../money";
import { button, heading, page, paragraph, table } from "../quotes/emails";
import { formatPhone } from "../shop";

// The two emails of a new order (docs/PLAN.md P3.3): the customer's, in their language, with
// what to pay and how; the shop's, in French like the back office, with a link to the order.

const messages = { fr, ar };

export type OrderEmailData = {
  reference: string;
  name: string;
  phone: string;
  email: string;
  company: string | null;
  taxId: string | null;
  fulfilment: Fulfilment;
  city: string | null;
  address: string | null;
  payment: PaymentMethod;
  proof: boolean;
  message: string | null;
  files: string[];
  /** Each line's total: TTC for cart lines, HT for a quote's (as on the quote). */
  lines: { designation: string; summary: OrderLine[]; quantity: number; total: number }[];
  linesAre: "ttc" | "ht";
  totals: { ht: number; vat: number; ttc: number };
  vatBasisPoints: number;
  deposit: number | null;
};

const money = (millimes: number) => formatDinars(millimes);

function linesText(data: OrderEmailData, colon: string, quantity: (count: number) => string) {
  return data.lines.flatMap((line) => [
    `${line.designation} · ${quantity(line.quantity)} · ${money(line.total)}`,
    ...line.summary.map((row) => `  - ${row.label}${colon}${row.value}`),
  ]);
}

function linesHtml(data: OrderEmailData, quantity: (count: number) => string) {
  return data.lines
    .map(
      (line) =>
        `    <p style="margin:16px 0 0;font-weight:bold">${escapeHtml(line.designation)} · ${escapeHtml(quantity(line.quantity))} · <span dir="ltr">${escapeHtml(money(line.total))}</span></p>\n${table(line.summary)}`,
    )
    .join("\n");
}

type TotalsLabels = { totalHt: string; vat: string; totalTtc: string; deposit: string };

function totalsRows(data: OrderEmailData, labels: TotalsLabels) {
  return [
    { label: labels.totalHt, value: money(data.totals.ht) },
    { label: labels.vat, value: money(data.totals.vat) },
    { label: labels.totalTtc, value: money(data.totals.ttc) },
    ...(data.deposit !== null ? [{ label: labels.deposit, value: money(data.deposit) }] : []),
  ];
}

export function customerOrderEmail(
  data: OrderEmailData & { to: string; locale: Locale; paymentText: string },
  shop: { phones: string[]; whatsappUrl: string; orderUrl: string },
): Email {
  const t = createTranslator({
    locale: data.locale,
    messages: messages[data.locale],
    namespace: "Email.order",
  });
  const colon = data.locale === "fr" ? " : " : ": ";
  const phones = shop.phones.map(formatPhone).join(" · ");
  const quantity = (count: number) => t("quantity", { count });
  const fulfilment =
    data.fulfilment === "pickup"
      ? t("pickup")
      : t("delivery", { address: data.address ?? "", city: data.city ?? "" });
  const totals = totalsRows(data, {
    totalHt: t("totalHt"),
    vat: t("vat", { rate: data.vatBasisPoints / 100 }),
    totalTtc: t("totalTtc"),
    deposit: t("deposit"),
  });
  const lines = data.linesAre === "ttc" ? t("linesTtc") : t("linesHt");

  const text = [
    t("greeting", { name: data.name }),
    "",
    t("intro"),
    "",
    `${t("reference")}${colon}${data.reference}`,
    "",
    t("items"),
    lines,
    ...linesText(data, colon, quantity),
    "",
    ...totals.map((row) => `${row.label}${colon}${row.value}`),
    "",
    t("fulfilmentTitle"),
    fulfilment,
    "",
    t("paymentTitle"),
    t(`payment.${data.payment}`),
    data.paymentText,
    ...(data.proof ? [t("proofReceived")] : []),
    ...(data.message ? ["", t("message"), data.message] : []),
    ...(data.files.length ? ["", t("files"), ...data.files.map((name) => `- ${name}`)] : []),
    "",
    t("next"),
    "",
    `${t("follow")}${colon}${shop.orderUrl}`,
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
        heading(t("items")),
        paragraph(lines, "margin:0;font-size:13px;color:#5c5560"),
        linesHtml(data, quantity),
        table(totals),
        heading(t("fulfilmentTitle")),
        paragraph(fulfilment),
        heading(t("paymentTitle")),
        paragraph(t(`payment.${data.payment}`), "margin:0;font-weight:bold"),
        paragraph(data.paymentText),
        ...(data.proof ? [paragraph(t("proofReceived"))] : []),
        ...(data.message ? [heading(t("message")), paragraph(data.message)] : []),
        ...(data.files.length ? [heading(t("files")), paragraph(data.files.join("\n"))] : []),
        paragraph(t("next")),
        button(shop.orderUrl, t("follow")),
        paragraph(`${t("whatsapp")}${colon}${shop.whatsappUrl}`, "font-size:14px;color:#5c5560"),
        paragraph(t("contact", { phones }), "font-size:14px;color:#5c5560"),
        paragraph(t("signature")),
      ].join("\n"),
    ),
  };
}

export function shopOrderEmail(data: OrderEmailData & { to: string[]; adminUrl: string }): Email {
  const t = createTranslator({ locale: "fr", messages: fr, namespace: "Email.order" });
  const shopT = createTranslator({ locale: "fr", messages: fr, namespace: "Email.order.shop" });
  const quantity = (count: number) => t("quantity", { count });
  const customer = [
    { label: "Nom", value: data.name },
    ...(data.company ? [{ label: "Société", value: data.company }] : []),
    ...(data.taxId ? [{ label: "Matricule fiscal", value: data.taxId }] : []),
    { label: "Téléphone", value: formatPhone(data.phone) },
    { label: "E-mail", value: data.email },
  ];
  const fulfilment =
    data.fulfilment === "pickup"
      ? shopT("pickup")
      : shopT("delivery", { address: data.address ?? "", city: data.city ?? "" });
  const payment = `${t(`payment.${data.payment}`)}${data.payment === "cash" ? "" : ` · ${data.proof ? shopT("proof") : shopT("noProof")}`}`;
  const totals = totalsRows(data, {
    totalHt: t("totalHt"),
    vat: t("vat", { rate: data.vatBasisPoints / 100 }),
    totalTtc: t("totalTtc"),
    deposit: t("deposit"),
  });
  const subject = shopT("subject", { reference: data.reference, total: money(data.totals.ttc) });
  const lines = data.linesAre === "ttc" ? t("linesTtc") : t("linesHt");

  const text = [
    shopT("intro"),
    "",
    data.reference,
    "",
    shopT("customer"),
    ...customer.map((row) => `- ${row.label} : ${row.value}`),
    "",
    `${shopT("fulfilment")} : ${fulfilment}`,
    `${shopT("payment")} : ${payment}`,
    "",
    t("items"),
    lines,
    ...linesText(data, " : ", quantity),
    "",
    ...totals.map((row) => `${row.label} : ${row.value}`),
    ...(data.message ? ["", t("message"), data.message] : []),
    ...(data.files.length ? ["", t("files"), ...data.files.map((name) => `- ${name}`)] : []),
    "",
    `${shopT("open")} : ${data.adminUrl}`,
  ].join("\n");

  return {
    to: data.to,
    subject,
    text,
    html: page(
      "fr",
      [
        paragraph(shopT("intro")),
        paragraph(data.reference, "font-weight:bold"),
        heading(shopT("customer")),
        table(customer),
        table([
          { label: shopT("fulfilment"), value: fulfilment },
          { label: shopT("payment"), value: payment },
        ]),
        heading(t("items")),
        paragraph(lines, "margin:0;font-size:13px;color:#5c5560"),
        linesHtml(data, quantity),
        table(totals),
        ...(data.message ? [heading(t("message")), paragraph(data.message)] : []),
        ...(data.files.length ? [heading(t("files")), paragraph(data.files.join("\n"))] : []),
        button(data.adminUrl, shopT("open")),
      ].join("\n"),
    ),
  };
}
