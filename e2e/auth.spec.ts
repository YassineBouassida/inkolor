import { expect, test, type Page } from "@playwright/test";
import { desc, inArray, like } from "drizzle-orm";
import { db, pool } from "../db/index.ts";
import { users, verifications } from "../db/schema.ts";

// Logs in for real: the magic link token is read from the database instead of an inbox.

const stamp = Date.now();
const staff = {
  id: crypto.randomUUID(),
  email: `e2e-staff-${stamp}@example.com`,
  name: "Équipe E2E",
  role: "staff" as const,
};
const customer = {
  id: crypto.randomUUID(),
  email: `e2e-customer-${stamp}@example.com`,
  name: "Client E2E",
  role: "customer" as const,
};
const unknownEmail = `e2e-unknown-${stamp}@example.com`;

test.beforeAll(async () => {
  await db.insert(users).values([staff, customer]);
});

test.afterAll(async () => {
  await db.delete(users).where(inArray(users.id, [staff.id, customer.id]));
  await db.delete(verifications).where(like(verifications.value, `%e2e-%-${stamp}@example.com%`));
  await pool.end();
});

async function requestLink(page: Page, email: string) {
  await page.getByLabel("Adresse email").fill(email);
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByRole("heading", { name: "Vérifiez votre boîte mail" })).toBeFocused();
}

async function latestLink(email: string) {
  const [row] = await db
    .select({ identifier: verifications.identifier })
    .from(verifications)
    .where(like(verifications.value, `%"${email}"%`))
    .orderBy(desc(verifications.createdAt))
    .limit(1);
  const token = row.identifier.replace("magic-link:", "");
  return `/api/auth/magic-link/verify?token=${token}&callbackURL=%2Fadmin&errorCallbackURL=%2Fconnexion`;
}

test("the back office redirects to the login page without a session", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/connexion\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Connexion" })).toBeVisible();

  await page.goto("/ar/admin");
  await expect(page).toHaveURL(/\/ar\/connexion\?next=%2Far%2Fadmin$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("staff logs in with a magic link, reaches /admin and logs out", async ({ page }) => {
  await page.goto("/admin");
  await requestLink(page, staff.email);

  await page.goto(await latestLink(staff.email));
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
  await expect(page.getByText(staff.email)).toBeVisible();

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/connexion\?next=/);
});

test("a link works only once", async ({ page }) => {
  await page.goto("/connexion");
  await requestLink(page, staff.email);
  const link = await latestLink(staff.email);
  await page.goto(link);
  await expect(page).toHaveURL(/\/admin$/);

  await page.context().clearCookies();
  await page.goto(link);
  await expect(page).toHaveURL(/\/connexion\?error=/);
  await expect(page.getByText("Ce lien a expiré ou a déjà été utilisé.")).toBeVisible();
});

test("a customer account can't use the back office", async ({ page }) => {
  await page.goto("/connexion");
  await requestLink(page, customer.email);
  await page.goto(await latestLink(customer.email));
  await expect(page.getByRole("heading", { name: "Accès réservé à l'équipe" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toHaveCount(0);
});

test("an unknown email gets the same answer and no account", async ({ page }) => {
  await page.goto("/connexion");
  await requestLink(page, unknownEmail);
  await page.goto(await latestLink(unknownEmail));
  await expect(page).toHaveURL(/\/connexion\?error=/);
  await expect(page.getByText("Ce lien a expiré ou a déjà été utilisé.")).toBeVisible();
});
