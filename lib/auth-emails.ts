import { createTranslator } from "next-intl";
import { localeDirection, type Locale } from "@/i18n/routing";
import ar from "@/messages/ar.json";
import fr from "@/messages/fr.json";
import { magicLinkMinutes } from "./auth-constants";
import { escapeHtml, type Email } from "./email";

const messages = { fr, ar };

export function magicLinkEmail(input: { to: string; name: string; url: string; locale: Locale }) {
  const t = createTranslator({
    locale: input.locale,
    messages: messages[input.locale],
    namespace: "Email.magicLink",
  });
  const greeting = t("greeting", { name: input.name });
  const body = t("body", { minutes: magicLinkMinutes });
  const url = escapeHtml(input.url);

  return {
    to: input.to,
    subject: t("subject"),
    text: [greeting, "", body, "", input.url, "", t("ignore")].join("\n"),
    html: `<!doctype html>
<html lang="${input.locale}" dir="${localeDirection[input.locale]}">
<body style="margin:0;padding:24px;background:#faf7f4;font-family:Arial,sans-serif;color:#1e1a21;line-height:1.6">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:14px;padding:32px">
    <p style="margin:0 0 24px;font-weight:bold;font-size:20px;color:#6c1878">INK'OLORS</p>
    <p>${escapeHtml(greeting)}</p>
    <p>${escapeHtml(body)}</p>
    <p style="margin:28px 0"><a href="${url}" style="display:inline-block;background:#6c1878;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:10px">${escapeHtml(t("button"))}</a></p>
    <p style="font-size:13px;color:#5c5560">${escapeHtml(t("ignore"))}</p>
  </div>
</body>
</html>`,
  } satisfies Email;
}
