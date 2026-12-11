import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { loginPath } from "@/lib/auth-paths";
import { canUseBackOffice } from "@/lib/roles";

// Who may see what in /admin (docs/BACK-OFFICE.md): admin everything, staff the day-to-day
// screens (requests, portfolio, customers). Every page and server action checks for itself: the
// proxy only looks for a session cookie, and a layout doesn't protect the pages under it.

export type BackOfficeUser = { id: string; name: string; email: string; role: string };

/** The signed-in user, once per request. */
export const currentUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
});

/** For pages: the login page without a session, a 404 without the right role. */
export async function requireBackOffice(path: string, { adminOnly = false } = {}) {
  const user = await currentUser();
  if (!user) redirect(loginPath("fr", path));
  if (!canUseBackOffice(user) || (adminOnly && user.role !== "admin")) notFound();
  return user as BackOfficeUser;
}

/** For server actions: throws instead of redirecting. */
export async function backOfficeAction({ adminOnly = false } = {}) {
  const user = await currentUser();
  if (!user || !canUseBackOffice(user) || (adminOnly && user.role !== "admin")) {
    throw new Error("Not allowed");
  }
  return user as BackOfficeUser;
}

export const isAdmin = (user: { role?: string | null }) => user.role === "admin";
