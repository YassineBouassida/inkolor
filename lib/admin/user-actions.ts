"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import * as z from "zod";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { auth } from "@/lib/auth";
import { logAction } from "./audit";
import { backOfficeAction } from "./guard";
import { bt } from "./i18n";

// Utilisateurs (docs/BACK-OFFICE.md), admin only: invite, change role, deactivate. Nobody changes
// their own role or access, so the shop can't lock itself out by mistake.

export type UserResult = { ok: true; message?: string } | { ok: false; error: string };

const teamRole = z.enum(["admin", "staff"]);

const inviteInput = z.object({
  name: z.string().trim().max(150),
  email: z.string().trim().toLowerCase().max(255),
  role: teamRole,
});

export async function inviteUser(raw: z.input<typeof inviteInput>): Promise<UserResult> {
  const admin = await backOfficeAction({ adminOnly: true });
  const parsed = inviteInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: bt("users.errors.failed") };
  const { name, email, role } = parsed.data;
  if (name.length < 2) return { ok: false, error: bt("users.errors.name") };
  if (!z.email().safeParse(email).success) return { ok: false, error: bt("users.errors.email") };

  const [existing] = await db.select().from(users).where(eq(users.email, email));
  if (existing?.role === "customer") return { ok: false, error: bt("users.errors.customer") };
  if (existing?.id === admin.id) return { ok: false, error: bt("users.errors.self") };
  let id = existing?.id;
  if (existing) {
    await db.update(users).set({ name, role, active: true }).where(eq(users.id, existing.id));
  } else {
    id = crypto.randomUUID();
    await db.insert(users).values({ id, name, email, role });
  }
  await logAction({
    userId: admin.id,
    action: existing ? "reinvited" : "invited",
    entityType: "user",
    entityId: id as string,
    data: { email, role },
  });

  try {
    // The usual login email: the account exists now, so the link works.
    await auth.api.signInMagicLink({
      body: { email, callbackURL: "/admin", metadata: { locale: "fr" } },
      headers: await headers(),
    });
  } catch (error) {
    console.error(`Invitation to ${email} not sent.`, error);
    return { ok: false, error: bt("users.errors.failed") };
  }
  return { ok: true, message: bt("users.invite.sent", { email }) };
}

async function teamMember(id: string, adminId: string) {
  if (id === adminId) return { error: bt("users.errors.self") };
  const [user] = await db.select().from(users).where(eq(users.id, id));
  if (!user || user.role === "customer") return { error: bt("users.errors.failed") };
  return { user };
}

export async function setUserRole(id: string, role: "admin" | "staff"): Promise<UserResult> {
  const admin = await backOfficeAction({ adminOnly: true });
  if (!teamRole.safeParse(role).success) return { ok: false, error: bt("users.errors.failed") };
  const found = await teamMember(String(id), admin.id);
  if ("error" in found) return { ok: false, error: found.error as string };
  await db.update(users).set({ role }).where(eq(users.id, found.user.id));
  await logAction({
    userId: admin.id,
    action: "role_changed",
    entityType: "user",
    entityId: found.user.id,
    data: { from: found.user.role, to: role },
  });
  return { ok: true };
}

export async function setUserActive(id: string, active: boolean): Promise<UserResult> {
  const admin = await backOfficeAction({ adminOnly: true });
  const found = await teamMember(String(id), admin.id);
  if ("error" in found) return { ok: false, error: found.error as string };
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ active: active === true })
      .where(eq(users.id, found.user.id));
    // Deactivated: signed out everywhere, now.
    if (!active) await tx.delete(sessions).where(eq(sessions.userId, found.user.id));
    await logAction(
      {
        userId: admin.id,
        action: active ? "reactivated" : "deactivated",
        entityType: "user",
        entityId: found.user.id,
      },
      tx,
    );
  });
  return { ok: true };
}
