import { routing, type Locale } from "@/i18n/routing";

const backOfficePath = new RegExp(`^(?:/(${routing.locales.join("|")}))?/admin(?:/|$)`);

/** Locale of a back-office URL ("/admin", "/ar/admin/devis"…), or null for any other URL. */
export function backOfficeLocale(pathname: string): Locale | null {
  const match = backOfficePath.exec(pathname);
  if (!match) return null;
  return (match[1] as Locale | undefined) ?? routing.defaultLocale;
}

/** Canonical path of a page for a locale: "/connexion" in French, "/ar/connexion" in Arabic. */
export function localizedPath(locale: Locale, path: string) {
  return locale === routing.defaultLocale ? path : `/${locale}${path}`;
}

export function loginPath(locale: Locale, next?: string) {
  const path = localizedPath(locale, "/connexion");
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/** Where to go after login. Only paths on this site, so the link can't send people elsewhere. */
export function safeNextPath(next: string | null | undefined, fallback: string) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  return next;
}
