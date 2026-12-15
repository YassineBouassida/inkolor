"use server";

import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { after } from "next/server";
import { createTranslator } from "next-intl";
import { db } from "@/db";
import { uploads, type PaymentMethod } from "@/db/schema";
import { orderLink } from "@/lib/account/access";
import { orderSettings } from "@/lib/admin/settings";
import { auth } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { localized } from "@/lib/localized";
import { formatDinars } from "@/lib/money";
import { quoteRecipients } from "@/lib/quotes/create";
import { checkContact, messages, type ContactInput } from "@/lib/quotes/submit";
import { whatsappHref } from "@/lib/shop";
import { getSiteData } from "@/lib/site-data";
import { siteUrl } from "@/lib/site-url";
import { checkDetails, depositOf, detailsInput, orderTotals, type CheckoutField } from "./checkout";
import { CartChangedError, createOrder } from "./create";
import { customerOrderEmail, shopOrderEmail } from "./emails";
import { cartLines, quoteOrderLines, type OrderSource } from "./sources";

export type { OrderSource } from "./sources";

// "Passer commande" (docs/PLAN.md P3.3), from the cart or from an accepted quote. Everything is
// checked again here; the lines and their prices come from the server, never from the browser.
// The browser sends the total it showed: if prices moved since, the order is refused and the
// customer sees the new one.

export type OrderResult =
  | {
      ok: true;
      reference: string;
      email: string;
      whatsappUrl: string;
      /** The customer's page for this order (its signed link). */
      orderUrl: string;
      totalTtc: number;
      deposit: number | null;
      payment: PaymentMethod;
    }
  | { ok: false; error: "invalid"; fields: CheckoutField[] }
  | { ok: false; error: "changed" | "empty" | "unavailable" | "rateLimited" | "server" };

export async function placeOrder(input: {
  from: OrderSource;
  contact: ContactInput;
  details: unknown;
  expectedTotalTtc: number;
}): Promise<OrderResult> {
  const parsed = detailsInput.safeParse(input.details);
  if (!parsed.success || !Number.isInteger(input.expectedTotalTtc)) {
    return { ok: false, error: "server" };
  }
  const details = checkDetails(parsed.data);
  // An order needs an email: the confirmation, then the proof (BAT) to approve.
  const noEmail = String(input.contact?.email ?? "").trim() === "";
  const checked = await checkContact(input.contact, noEmail ? ["email"] : []);
  if (!checked.ok) {
    const result = checked.result;
    // The honeypot: answered like a success, nothing stored.
    if (result.ok) {
      return {
        ok: true,
        reference: "",
        email: "",
        whatsappUrl: "",
        orderUrl: "",
        totalTtc: 0,
        deposit: null,
        payment: parsed.data.payment,
      };
    }
    if (result.error === "invalid") {
      return {
        ok: false,
        error: "invalid",
        fields: [...result.fields, ...(details.ok ? [] : details.fields)],
      };
    }
    return { ok: false, error: result.error === "rateLimited" ? "rateLimited" : "server" };
  }
  if (!details.ok) return { ok: false, error: "invalid", fields: details.fields };
  const { contact, locale } = checked;
  const { payment, proof } = details.details;

  const lines = input.from.kind === "quote" ? await quoteOrderLines(input.from) : await cartLines();
  if (lines === "empty" || lines === "unavailable") return { ok: false, error: lines };
  const totals = orderTotals(
    lines.items.map((item) => ({ totalHt: item.totalHtMillimes })),
    lines.vatBasisPoints,
    lines.vatOn,
  );
  if (totals.ttc < 0) return { ok: false, error: "unavailable" };
  if (totals.ttc !== input.expectedTotalTtc) return { ok: false, error: "changed" };
  const settings = await orderSettings();
  const deposit = depositOf(totals.ttc, settings.depositBasisPoints);

  // The proof counts only if it's a real, free payment proof.
  const [proofRow] = proof
    ? await db
        .select({ id: uploads.id })
        .from(uploads)
        .where(
          and(
            eq(uploads.id, proof),
            eq(uploads.purpose, "payment_proof"),
            eq(uploads.status, "uploaded"),
            isNull(uploads.orderId),
          ),
        )
    : [];

  let created: Awaited<ReturnType<typeof createOrder>>;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    created = await createOrder({
      quoteRequestId: lines.quoteRequestId,
      name: contact.name,
      company: contact.company,
      taxId: details.details.taxId,
      phone: contact.phone,
      email: contact.email!,
      fulfilment: details.details.fulfilment,
      city: details.details.city,
      address: details.details.address,
      paymentMethod: payment,
      paymentStatus: proofRow ? "proof_received" : "pending",
      totalHtMillimes: totals.ht,
      vatMillimes: totals.vat,
      totalTtcMillimes: totals.ttc,
      vatBasisPoints: lines.vatBasisPoints,
      depositBasisPoints: settings.depositBasisPoints,
      depositMillimes: deposit,
      message: details.details.message,
      locale,
      customerId: session?.user.id ?? null,
      items: lines.items,
      uploadIds: [...lines.uploadIds, ...(proofRow ? [proofRow.id] : [])],
      cart: lines.cart,
    });
  } catch (error) {
    if (error instanceof CartChangedError) return { ok: false, error: "changed" };
    console.error("Order not stored:", error);
    return { ok: false, error: "server" };
  }

  const { reference, id } = created;
  const t = createTranslator({ locale, messages: messages[locale], namespace: "Checkout" });
  const { contact: shop } = await getSiteData();
  const orderUrl = orderLink(id, locale);
  const whatsappUrl = whatsappHref(
    shop.whatsapp,
    t("whatsappText", { reference, total: formatDinars(totals.ttc) }),
  );

  after(async () => {
    const data = {
      reference,
      ...contact,
      email: contact.email!,
      taxId: details.details.taxId,
      fulfilment: details.details.fulfilment,
      city: details.details.city,
      address: details.details.address,
      payment,
      proof: !!proofRow,
      message: details.details.message,
      files: created.files
        .filter((file) => file.purpose !== "payment_proof")
        .map((file) => file.name),
      linesAre: lines.vatOn === "lines" ? ("ttc" as const) : ("ht" as const),
      totals,
      vatBasisPoints: lines.vatBasisPoints,
      deposit,
    };
    const lineRows = (language: "fr" | "ar") =>
      lines.items.map((item) => {
        const name = (item.config as { name?: { fr: string; ar?: string } } | null)?.name;
        return {
          designation: name ? localized(name, language) : item.designation,
          summary: item.summary[language],
          quantity: item.quantity,
          total:
            lines.vatOn === "lines"
              ? orderTotals([{ totalHt: item.totalHtMillimes }], lines.vatBasisPoints, "lines").ttc
              : item.totalHtMillimes,
        };
      });
    const paymentText =
      payment === "cash"
        ? t("paymentCash")
        : ((payment === "transfer" ? settings.transfer : settings.d17) ?? t("toConfirm"));
    try {
      await sendEmail(
        customerOrderEmail(
          { ...data, lines: lineRows(locale), to: data.email, locale, paymentText },
          { phones: shop.phones, whatsappUrl, orderUrl },
        ),
      );
    } catch (error) {
      console.error(`Order ${reference}: the customer email failed.`, error);
    }
    try {
      const to = await quoteRecipients();
      if (to.length === 0) return;
      await sendEmail(
        shopOrderEmail({
          ...data,
          lines: lineRows("fr"),
          to,
          adminUrl: `${siteUrl}/admin/commandes/${id}`,
        }),
      );
    } catch (error) {
      console.error(`Order ${reference}: the shop email failed.`, error);
    }
  });

  return {
    ok: true,
    reference,
    email: contact.email!,
    whatsappUrl,
    orderUrl,
    totalTtc: totals.ttc,
    deposit,
    payment,
  };
}
