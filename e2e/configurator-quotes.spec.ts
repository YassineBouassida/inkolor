import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { quoteRequests, uploads } from "../db/schema.ts";
import { removeE2eQuotes, removeE2eUploads } from "./cleanup.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Quote requests from the 3D configurators (docs/PLAN.md P2.7): sent with the pictures and a
// snapshot of the 3D, stored with the configuration and the server's dieline or plan, and shown
// in the back office.

test.use({
  viewport: { width: 1440, height: 1000 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});
const staff = testUser("staff", "E2E Atelier configurateurs");
test.beforeAll(() => createUsers(staff));
test.afterAll(async () => {
  await removeE2eQuotes();
  await removeE2eUploads();
  await removeUsers(staff);
});
const canvasTimeout = { timeout: 15_000 };

const logo = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#6c1878"/></svg>`,
);

async function contact(page: Page, name: string) {
  await page.getByLabel("Nom et prénom").fill(name);
  await page.getByLabel("Téléphone", { exact: false }).first().fill("20 123 456");
  await page.getByLabel("Ville").fill("Sfax");
}

async function sentQuote(page: Page) {
  const reference = await page.getByTestId("quote-reference").textContent();
  expect(reference).toMatch(/^IO-\d{4}-\d{4,}$/);
  const [quote] = await db
    .select()
    .from(quoteRequests)
    .where(eq(quoteRequests.reference, reference!));
  const files = await db.select().from(uploads).where(eq(uploads.quoteRequestId, quote.id));
  return { quote, files };
}

test("a box request goes with its pictures, 3D view and dieline", async ({ page }) => {
  await page.goto("/sur-mesure/boites");
  await expect(page.locator("canvas")).toBeVisible(canvasTimeout);
  await page.getByRole("checkbox", { name: "Face avant" }).check();
  const name = `e2e-box-${Date.now()}.svg`;
  await page
    .locator('input[data-face="front"]')
    .setInputFiles({ name, mimeType: "image/svg+xml", buffer: logo });
  await expect(page.getByText(`${name} · reçu`)).toBeVisible({ timeout: 15_000 });

  // A wrong phone is caught first.
  await page.getByLabel("Nom et prénom").fill("E2E Boîte 3D");
  await page.getByLabel("Téléphone", { exact: false }).first().fill("12");
  await page.getByRole("button", { name: "Envoyer ma demande de devis" }).click();
  // The first send also uploads the 3D view: longer on a cold dev server.
  await expect(page.getByText("Ce numéro n'est pas valide.")).toBeVisible({ timeout: 15_000 });

  await contact(page, "E2E Boîte 3D");
  await page.getByRole("button", { name: "Envoyer ma demande de devis" }).click();
  await expect(page.getByRole("heading", { name: "Demande envoyée" })).toBeVisible();

  const { quote, files } = await sentQuote(page);
  expect(quote).toMatchObject({
    source: "box",
    modelId: "mailer-0427",
    quantity: 100,
    city: "Sfax",
    phone: "+21620123456",
  });
  expect(quote.config).toMatchObject({ configurator: "box", config: { zones: ["front"] } });
  const purposes = files.map((file) => `${file.purpose}:${file.face ?? ""}`).sort();
  expect(purposes).toEqual(["artwork:front", "dieline:", "dieline:", "snapshot:"]);
  expect(files.find((file) => file.purpose === "snapshot")!.sizeBytes).toBeGreaterThan(5_000);
  expect(
    files
      .filter((file) => file.purpose === "dieline")
      .map((file) => file.mimeType)
      .sort(),
  ).toEqual(["application/pdf", "image/svg+xml"]);

  // The back office shows it as a 3D box request.
  await loginAs(page, staff, `/admin/devis/${quote.id}`);
  await expect(page.getByText("Boîte 3D").first()).toBeVisible();
  await expect(page.getByText("Faces imprimées")).toBeVisible();
  await expect(page.getByRole("img", { name: "Aperçu 3D envoyé par le client" })).toBeVisible();
  await expect(page.getByText("Face : Face avant")).toBeVisible();
  await expect(page.getByText("Plan de découpe ·").first()).toBeVisible();
  // The box in 3D as sent, read only.
  await expect(
    page.getByRole("region", { name: "Configuration en 3D" }).locator("canvas"),
  ).toBeVisible(canvasTimeout);
});

test("a floor display request goes with its address and plan", async ({ page }) => {
  await page.goto("/sur-mesure/presentoir");
  await expect(page.locator("canvas")).toBeVisible(canvasTimeout);
  await contact(page, "E2E Présentoir 3D");
  await page.getByLabel("Adresse de livraison").fill("Route de Tunis, km 4");
  await page.getByRole("button", { name: "Envoyer ma demande de devis" }).click();
  await expect(page.getByRole("heading", { name: "Demande envoyée" })).toBeVisible();

  const { quote, files } = await sentQuote(page);
  expect(quote).toMatchObject({
    source: "display",
    modelId: "presentoir-sol",
    address: "Route de Tunis, km 4",
    indicativeTotalMillimes: null,
  });
  const plan = files.find((file) => file.purpose === "dieline");
  expect(plan?.originalName).toMatch(/^Plan-presentoir-IO-.*\.svg$/);

  await loginAs(page, staff, `/admin/devis/${quote.id}`);
  await expect(page.getByText("Présentoir 3D").first()).toBeVisible();
  await expect(page.getByText("Route de Tunis, km 4")).toBeVisible();
  await expect(page.getByText("Plan coté ·")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Configuration en 3D" }).locator("canvas"),
  ).toBeVisible(canvasTimeout);
});
