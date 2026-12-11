import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { quoteLines, quoteRequests } from "../db/schema.ts";
import { signedQuery } from "../lib/storage/signing.ts";
import { removeE2eQuotes } from "./cleanup.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Back office, Demandes de devis (docs/BACK-OFFICE.md): list, search, detail, follow-up, price
// lines, archive, timeline. On a phone-sized screen too.

const staff = testUser("staff", "Équipe Devis E2E");
const stamp = String(Date.now()).slice(-8);
const reference = `IO-E2E-${stamp}`;
let quoteId: number;

test.beforeAll(async () => {
  await createUsers(staff);
  const [{ id }] = await db
    .insert(quoteRequests)
    .values({
      reference,
      source: "contact",
      name: "E2E Client Back office",
      phone: `+2162${stamp.slice(-7)}`,
      email: "e2e-bo@example.com",
      message: "Des étiquettes rondes pour du miel.",
      config: { product: "autre" },
      locale: "fr",
    })
    .$returningId();
  quoteId = id;
});

test.afterAll(async () => {
  await removeE2eQuotes();
  await removeUsers(staff);
});

test.use({ viewport: { width: 1440, height: 900 } });

test("the dashboard counts new requests and lists the latest", async ({ page }) => {
  await loginAs(page, staff);
  await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Nouvelles demandes/ })).toBeVisible();
  await expect(page.getByRole("link", { name: reference })).toBeVisible();
  // Staff doesn't see the admin-only screens.
  const nav = page.getByRole("navigation", { name: "Back office" });
  await expect(nav.getByRole("link", { name: "Demandes de devis" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Paramètres" })).toHaveCount(0);
});

test("search, follow-up, price lines and archive", async ({ page }) => {
  await loginAs(page, staff, "/admin/devis");
  await page.getByLabel("Rechercher").fill(stamp.slice(-7));
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page.getByText("1 demande", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: reference }).click();
  await expect(page.getByRole("heading", { level: 1, name: reference })).toBeVisible();
  // Scoped: Next keeps the list page in the DOM, hidden, for the back button.
  const request = page.getByRole("region", { name: "Demande", exact: true });
  await expect(request).toContainText("Des étiquettes rondes pour du miel.");
  await expect(request).toContainText("Autre projet");

  // Follow-up: status and assignee, written to the timeline.
  const follow = page.getByRole("region", { name: "Suivi", exact: true });
  await follow.getByLabel("Statut").selectOption({ label: "En étude" });
  await follow.getByLabel("Suivi par").selectOption({ label: staff.name });
  await follow.getByLabel("Notes internes").fill("Rappeler après 14 h.");
  await follow.getByRole("button", { name: "Enregistrer" }).click();
  const timeline = page.getByRole("region", { name: "Historique" });
  await expect(timeline).toContainText("Statut : Nouveau → En étude");
  await expect(timeline).toContainText(`Suivie par : ${staff.name}`);
  await expect(timeline).toContainText(staff.name);

  // Price lines: 500 × 0,250 + 15,000 = 140,000 HT, 26,600 TVA, 166,600 TTC.
  const lines = page.getByRole("region", { name: "Lignes du devis" });
  await lines.getByRole("button", { name: "Ajouter une ligne" }).click();
  await lines.getByLabel("Désignation").nth(0).fill("Étiquettes rondes Ø 50 mm");
  await lines.getByLabel("Qté").nth(0).fill("500");
  await lines.getByLabel("Prix unitaire HT (DT)").nth(0).fill("0,250");
  await lines.getByRole("button", { name: "Ajouter une ligne" }).click();
  await lines.getByLabel("Désignation").nth(1).fill("Calage");
  await lines.getByLabel("Prix unitaire HT (DT)").nth(1).fill("15");
  await expect(lines).toContainText("166,600 DT");
  await lines.getByRole("button", { name: "Enregistrer" }).click();
  await expect(timeline).toContainText("Lignes du devis modifiées (total HT 140,000 DT)");
  const stored = await db.select().from(quoteLines).where(eq(quoteLines.quoteRequestId, quoteId));
  expect(stored.map((line) => line.unitPriceMillimes)).toEqual([250, 15000]);

  // Archived requests leave the list, and come back with the filter.
  await follow.getByRole("button", { name: "Archiver la demande" }).click();
  await expect(page.getByText("Cette demande est archivée.")).toBeVisible();
  await page.goto(`/admin/devis?q=${stamp.slice(-7)}`);
  await expect(page.getByText("Aucune demande", { exact: true })).toBeVisible();
  await page.goto(`/admin/devis?q=${stamp.slice(-7)}&archives=1`);
  await expect(page.getByRole("link", { name: reference })).toBeVisible();
});

test("quote PDF, email, then the customer accepts it from the link", async ({ page }) => {
  const sendReference = `IO-E2E-S${stamp.slice(-6)}`;
  const [{ id }] = await db
    .insert(quoteRequests)
    .values({
      reference: sendReference,
      source: "product",
      name: "E2E Client Devis",
      phone: "+21622500930",
      email: "e2e-devis@example.com",
      locale: "fr",
      status: "studying",
    })
    .$returningId();
  await db.insert(quoteLines).values([
    {
      quoteRequestId: id,
      position: 0,
      designation: "Flyers A5",
      quantity: 1000,
      unitPriceMillimes: 120,
    },
  ]);

  await loginAs(page, staff, `/admin/devis/${id}`);
  const send = page.getByRole("region", { name: "Devis", exact: true });
  await send.getByRole("button", { name: "Générer le devis PDF" }).click();
  await expect(send.getByText("Devis PDF généré.")).toBeVisible();
  await expect(send.getByRole("link", { name: /^Devis du / })).toHaveCount(1);
  await send.getByRole("button", { name: "Envoyer par email" }).click();
  await expect(send.getByText("Devis envoyé par email.")).toBeVisible();
  const timeline = page.getByRole("region", { name: "Historique" });
  await expect(timeline).toContainText("Devis envoyé par e-mail à e2e-devis@example.com");
  await expect(timeline).toContainText("Statut : En étude → Devis envoyé");

  // The customer's link: signed by the server; a wrong signature shows nothing.
  await page.context().clearCookies();
  await page.goto(`/devis/${id}?expires=9999999999&signature=${"x".repeat(43)}`);
  await expect(page.getByRole("heading", { name: "Lien invalide" })).toBeVisible();
  await page.goto(`/devis/${id}?${signedQuery("quote", String(id), 3600)}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Devis ${sendReference}`);
  // 1000 × 0,120 = 120,000 HT + 22,800 TVA = 142,800 TTC.
  await expect(page.getByText("142,800 DT")).toBeVisible();
  await expect(page.getByRole("link", { name: "Télécharger le devis (PDF)" })).toBeVisible();
  await page.getByRole("button", { name: "Accepter le devis" }).click();
  await expect(page.getByText("Devis accepté. Merci !")).toBeVisible();
  const [stored] = await db.select().from(quoteRequests).where(eq(quoteRequests.id, id));
  expect(stored.status).toBe("accepted");
});

test("on a phone: the menu sheet and request cards", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, staff);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Demandes de devis" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Demandes de devis" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the Arabic address of the back office opens the French one", async ({ page }) => {
  await loginAs(page, staff);
  await page.goto("/ar/admin/devis");
  await expect(page).toHaveURL(/\/admin\/devis$/);
});
