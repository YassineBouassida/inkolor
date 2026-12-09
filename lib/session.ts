import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Locale } from "@/i18n/routing";
import { auth } from "./auth";
import { localizedPath, loginPath } from "./auth-paths";

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/**
 * Session of the person on a back-office page; sends them to the login page if there is none.
 * Pages and server actions call this themselves: the proxy only checks that a cookie exists.
 */
export async function requireSession(locale: Locale, path: string) {
  const session = await getSession();
  if (!session) redirect(loginPath(locale, localizedPath(locale, path)));
  return session;
}
