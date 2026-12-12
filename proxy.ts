import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { backOfficeLocale, loginPath } from "./lib/auth-paths";
import { isProductSlug } from "./lib/product-slugs";
import { routing } from "./i18n/routing";

const intlProxy = createMiddleware(routing);

// "/produits/<slug>" or "/ar/produits/<slug>" ("/fr/…" is first redirected by next-intl).
const productPath = /^(?:\/(ar))?\/produits\/([^/]+)\/?$/;

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const adminLocale = backOfficeLocale(pathname);
  // The back office is in French only: "/ar/admin/…" opens "/admin/…".
  if (adminLocale && adminLocale !== routing.defaultLocale) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(adminLocale.length + 1);
    return NextResponse.redirect(url);
  }
  // Quick check only (is there a session cookie at all?). Back-office pages verify the session
  // and the role themselves.
  if (adminLocale && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL(loginPath(adminLocale, pathname), request.url));
  }
  // An unknown product gets a real 404 (see lib/product-slugs.ts): any path under /<locale>
  // that no page matches reaches the [...rest] catch-all.
  const product = productPath.exec(pathname);
  if (product && !(await isProductSlug(product[2]))) {
    const locale = product[1] ?? routing.defaultLocale;
    return NextResponse.rewrite(new URL(`/${locale}/produit-introuvable`, request.url));
  }
  return intlProxy(request);
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
