import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { backOfficeLocale, loginPath } from "./lib/auth-paths";
import { routing } from "./i18n/routing";

const intlProxy = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const adminLocale = backOfficeLocale(pathname);
  // Quick check only (is there a session cookie at all?). Back-office pages verify the session
  // and the role themselves.
  if (adminLocale && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL(loginPath(adminLocale, pathname), request.url));
  }
  return intlProxy(request);
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
