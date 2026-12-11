import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { db } from "../db/index.ts";
import { auditLog, users } from "../db/schema.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Paramètres and Utilisateurs (docs/BACK-OFFICE.md), admin only. The settings tests save the
// values already there, so the shop's details stay as they are.

const admin = testUser("admin", "Admin Paramètres E2E");
const staff = testUser("staff", "Équipe Paramètres E2E");
const invitedEmail = `e2e-invited-${Date.now()}@example.com`;

test.beforeAll(async () => {
  await createUsers(admin, staff);
});

test.afterAll(async () => {
  const invited = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, invitedEmail));
  await db.delete(auditLog).where(inArray(auditLog.userId, [admin.id, staff.id]));
  if (invited.length) await db.delete(users).where(eq(users.id, invited[0].id));
  await removeUsers(admin, staff);
});

test.use({ viewport: { width: 1440, height: 900 } });

test("staff can't open the admin-only screens", async ({ page }) => {
  await loginAs(page, staff);
  // A "page introuvable" inside the back office (streamed, so the status stays 200).
  for (const [path, title] of [
    ["/admin/parametres", "Paramètres"],
    ["/admin/utilisateurs", "Utilisateurs"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Enregistrer" })).toHaveCount(0);
  }
});

test("settings are checked and saved", async ({ page }) => {
  await loginAs(page, admin, "/admin/parametres");
  const contact = page.getByRole("region", { name: "Coordonnées de l'atelier" });
  const phones = contact.getByLabel("Téléphones");
  const original = await phones.inputValue();
  await phones.fill(`${original}\n12`);
  await contact.getByRole("button", { name: "Enregistrer" }).click();
  await expect(contact.getByText("Numéro invalide : 12")).toBeVisible();
  await phones.fill(original);
  await contact.getByRole("button", { name: "Enregistrer" }).click();
  await expect(contact.getByText("Enregistré.")).toBeVisible();

  const vat = page.getByRole("region", { name: "TVA" });
  const rate = await vat.getByLabel("Taux de TVA (%)").inputValue();
  await vat.getByLabel("Taux de TVA (%)").fill("abc");
  await vat.getByRole("button", { name: "Enregistrer" }).click();
  await expect(vat.getByText(/Taux invalide/)).toBeVisible();
  await vat.getByLabel("Taux de TVA (%)").fill(rate);
  await vat.getByRole("button", { name: "Enregistrer" }).click();
  await expect(vat.getByText("Enregistré.")).toBeVisible();

  const notifications = page.getByRole("region", { name: "Notifications" });
  const recipients = notifications.getByLabel("Destinataires des nouvelles demandes");
  const before = await recipients.inputValue();
  await recipients.fill("pas-une-adresse");
  await notifications.getByRole("button", { name: "Enregistrer" }).click();
  await expect(notifications.getByText("Adresse e-mail invalide : pas-une-adresse")).toBeVisible();
  await recipients.fill(before);
  await notifications.getByRole("button", { name: "Enregistrer" }).click();
  await expect(notifications.getByText("Enregistré.")).toBeVisible();
});

test("an admin invites, promotes and deactivates a team member", async ({ page }) => {
  await loginAs(page, admin, "/admin/utilisateurs");
  // No buttons on your own row.
  const self = page.getByRole("listitem", { name: admin.name });
  await expect(self.getByRole("button")).toHaveCount(0);

  await page.getByLabel("Nom").fill("E2E Invitée");
  await page.getByLabel("E-mail").fill(invitedEmail);
  await page.getByRole("button", { name: "Envoyer l'invitation" }).click();
  await expect(page.getByText(`Invitation envoyée à ${invitedEmail}.`)).toBeVisible();

  const row = page.getByRole("listitem", { name: "E2E Invitée" });
  await expect(row).toContainText("Équipe");
  await row.getByRole("button", { name: "Passer administrateur" }).click();
  await expect(row).toContainText("Administrateur");
  await row.getByRole("button", { name: "Désactiver" }).click();
  await expect(row).toContainText("Désactivé");
  const [stored] = await db.select().from(users).where(eq(users.email, invitedEmail));
  expect(stored).toMatchObject({ role: "admin", active: false });
});
