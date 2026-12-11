import { expect, type Page } from "@playwright/test";
import { desc, eq, inArray, like } from "drizzle-orm";
import { db } from "../db/index.ts";
import { users, verifications } from "../db/schema.ts";

// Logs in for real with a magic link: requested from Better Auth, token read from the database.

export type TestUser = { id: string; email: string; name: string; role: "admin" | "staff" };

export function testUser(role: TestUser["role"], name: string): TestUser {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return { id: crypto.randomUUID(), email: `e2e-${role}-${stamp}@example.com`, name, role };
}

export async function createUsers(...people: TestUser[]) {
  await db.insert(users).values(people);
}

export async function removeUsers(...people: TestUser[]) {
  if (people.length === 0) return;
  await db.delete(users).where(
    inArray(
      users.id,
      people.map((person) => person.id),
    ),
  );
  for (const person of people) {
    await db.delete(verifications).where(like(verifications.value, `%${person.email}%`));
  }
}

export async function loginAs(page: Page, person: TestUser, path = "/admin") {
  const response = await page.request.post("/api/auth/sign-in/magic-link", {
    data: { email: person.email, callbackURL: path },
  });
  expect(response.ok()).toBe(true);
  const [row] = await db
    .select({ identifier: verifications.identifier })
    .from(verifications)
    .where(like(verifications.value, `%"${person.email}"%`))
    .orderBy(desc(verifications.createdAt))
    .limit(1);
  const token = row.identifier.replace("magic-link:", "");
  await page.goto(
    `/api/auth/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent(path)}`,
  );
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[/?]/g, "\\$&")}$`));
}

export async function userRole(id: string) {
  const [row] = await db.select({ role: users.role }).from(users).where(eq(users.id, id));
  return row?.role;
}
