import { createTranslator } from "next-intl";
import type { Fulfilment } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import ar from "@/messages/ar.json";
import fr from "@/messages/fr.json";
import type { Email } from "../email";
import { button, page, paragraph } from "../quotes/emails";
import type { NotifiedStatus } from "./rules";

// The emails around an order after it's placed (docs/PLAN.md P3.4): the BAT to the customer,
// in their language, with their order's link; the customer's answers and files to the shop.

const messages = { fr, ar };

export function proofSentEmail(data: {
  to: string;
  locale: Locale;
  name: string;
  reference: string;
  version: number;
  note: string | null;
  url: string;
}): Email {
  const t = createTranslator({
    locale: data.locale,
    messages: messages[data.locale],
    namespace: "Email.proof",
  });
  const body = t("body", { reference: data.reference, version: data.version });
  return {
    to: data.to,
    subject: t("subject", { reference: data.reference }),
    text: [
      t("greeting", { name: data.name }),
      "",
      body,
      ...(data.note ? ["", t("note"), data.note] : []),
      "",
      `${t("button")} : ${data.url}`,
      "",
      t("signature"),
    ].join("\n"),
    html: page(
      data.locale,
      [
        paragraph(t("greeting", { name: data.name })),
        paragraph(body),
        ...(data.note
          ? [paragraph(t("note"), "margin:0;font-weight:bold"), paragraph(data.note)]
          : []),
        button(data.url, t("button")),
        paragraph(t("signature")),
      ].join("\n"),
    ),
  };
}

export type ShopNotice =
  | { kind: "files"; files: string[] }
  | { kind: "paymentProof" }
  | { kind: "proofApproved"; version: number }
  | { kind: "proofRejected"; version: number; comment: string };

/** To the shop, in French: what the customer just did on their order. */
export function shopNoticeEmail(
  data: { to: string[]; name: string; reference: string; adminUrl: string },
  notice: ShopNotice,
): Email {
  const t = createTranslator({ locale: "fr", messages: fr, namespace: "Email.orderNotice" });
  const values = { name: data.name, reference: data.reference };
  const body =
    notice.kind === "files"
      ? t("files", { ...values, files: notice.files.join(", ") })
      : notice.kind === "paymentProof"
        ? t("paymentProof", values)
        : notice.kind === "proofApproved"
          ? t("proofApproved", { ...values, version: notice.version })
          : t("proofRejected", { ...values, version: notice.version });
  const comment = notice.kind === "proofRejected" ? notice.comment : null;
  return {
    to: data.to,
    subject: t(`subject.${notice.kind}`, values),
    text: [body, ...(comment ? ["", comment] : []), "", `${t("open")} : ${data.adminUrl}`].join(
      "\n",
    ),
    html: page(
      "fr",
      [
        paragraph(body),
        ...(comment
          ? [paragraph(comment, "padding:12px 16px;background:#faf7f4;border-radius:10px")]
          : []),
        button(data.adminUrl, t("open")),
      ].join("\n"),
    ),
  };
}

/** An order's new status (P3.5), in the customer's language, with the order's link. */
export function orderStatusEmail(data: {
  to: string;
  locale: Locale;
  name: string;
  reference: string;
  status: NotifiedStatus;
  fulfilment: Fulfilment;
  url: string;
}): Email {
  const t = createTranslator({
    locale: data.locale,
    messages: messages[data.locale],
    namespace: "Email.orderStatus",
  });
  // "Prête": to pick up at the workshop, or the shop calls about the delivery.
  const key = data.status === "ready" ? `ready.${data.fulfilment}` : data.status;
  const body = t(`body.${key as "production"}`, { reference: data.reference });
  return {
    to: data.to,
    subject: t(`subject.${data.status}`, { reference: data.reference }),
    text: [
      t("greeting", { name: data.name }),
      "",
      body,
      "",
      `${t("button")} : ${data.url}`,
      "",
      t("signature"),
    ].join("\n"),
    html: page(
      data.locale,
      [
        paragraph(t("greeting", { name: data.name })),
        paragraph(body),
        button(data.url, t("button")),
        paragraph(t("signature")),
      ].join("\n"),
    ),
  };
}
