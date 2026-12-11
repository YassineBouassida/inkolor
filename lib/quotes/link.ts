import type { Locale } from "@/i18n/routing";
import { localizedPath } from "@/lib/auth-paths";
import { siteUrl } from "@/lib/site-url";
import { signedQuery, verifySignature } from "@/lib/storage/signing";

// The customer's link to see and accept a quote (/devis/<id>?expires=…&signature=…): signed by
// the server, so nobody can open someone else's quote by changing the number.

const linkDays = 90;

export function quoteLink(id: number, locale: Locale) {
  const query = signedQuery("quote", String(id), linkDays * 24 * 60 * 60);
  return `${siteUrl}${localizedPath(locale, `/devis/${id}`)}?${query}`;
}

export function verifyQuoteLink(id: string, params: { expires?: string; signature?: string }) {
  return verifySignature(
    "quote",
    id,
    new URLSearchParams({ expires: params.expires ?? "", signature: params.signature ?? "" }),
  );
}
