import { expect, test, type Locator, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { db } from "../db/index.ts";
import { quoteRequests, uploads } from "../db/schema.ts";
import { removeE2eQuotes, removeE2eUploads } from "./cleanup.ts";

// Quote requests (docs/PLAN.md P1.10): from a product page, the custom-job form and the contact
// form, stored with a reference; emails go to the server console on the e2e server.

test.use({ viewport: { width: 1440, height: 900 } });
test.afterAll(async () => {
  await removeE2eQuotes();
  await removeE2eUploads();
});

const referencePattern = /^IO-\d{4}-\d{4,}$/;

async function storedQuote(page: Page) {
  const reference = (await page.getByTestId("quote-reference").textContent()) ?? "";
  expect(reference).toMatch(referencePattern);
  const [quote] = await db
    .select()
    .from(quoteRequests)
    .where(eq(quoteRequests.reference, reference));
  return quote;
}

async function fillContact(form: Locator, name: string) {
  await form.getByLabel("Nom et prénom").fill(name);
  await form.getByLabel("Téléphone").fill("22 500 930");
  await form.getByLabel("E-mail (facultatif)").fill("e2e-client@example.com");
}

test("a product request: configure, contact details, reference and WhatsApp", async ({ page }) => {
  await page.goto("/produits/cartes-de-visite");
  const pdf = await PDFDocument.create();
  pdf.addPage([(89 * 72) / 25.4, (59 * 72) / 25.4]);
  await page.getByTestId("artwork-input").setInputFiles({
    name: "e2e-devis-carte.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await expect(page.locator("[data-level]").first()).toBeVisible();
  await page
    .getByRole("complementary", { name: "Votre demande" })
    .getByRole("button", { name: "Demander un devis" })
    .click();

  const contact = page.getByRole("form", { name: "Vos coordonnées" });
  await expect(contact.getByRole("heading", { name: "Vos coordonnées" })).toBeFocused();
  await expect(contact).toContainText("Standard 85 × 55 mm");
  await expect(contact).toContainText("e2e-devis-carte.pdf");

  // Checked on the server: a missing name and a wrong number come back as field errors.
  await contact.getByLabel("Téléphone").fill("12");
  await contact.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(contact.getByText("Indiquez votre nom.")).toBeVisible();
  await expect(contact.getByText("Ce numéro n'est pas valide.")).toBeVisible();
  await expect(contact.getByLabel("Nom et prénom")).toBeFocused();

  await fillContact(contact, "E2E Produit");
  await contact.getByRole("button", { name: "Envoyer ma demande" }).click();
  const sent = page.getByRole("region", { name: "Demande envoyée" });
  await expect(sent.getByRole("heading")).toBeFocused();
  await expect(sent).toContainText("Un récapitulatif a été envoyé à e2e-client@example.com.");

  const quote = await storedQuote(page);
  expect(quote).toMatchObject({
    source: "product",
    name: "E2E Produit",
    phone: "+21622500930",
    email: "e2e-client@example.com",
    quantity: 500,
    locale: "fr",
    status: "new",
  });
  expect(quote.config).toMatchObject({
    product: "cartes-de-visite",
    values: { sides: "recto-verso" },
  });
  const [file] = await db.select().from(uploads).where(eq(uploads.quoteRequestId, quote.id));
  expect(file.originalName).toBe("e2e-devis-carte.pdf");

  const whatsapp = new URL(
    (await sent.getByRole("link", { name: "Continuer sur WhatsApp" }).getAttribute("href")) ?? "",
  );
  expect(whatsapp.searchParams.get("text")).toContain(
    `Bonjour, voici ma demande de devis ${quote.reference} : Cartes de visite`,
  );
});

test("the custom-job form is stored as a custom request", async ({ page }) => {
  await page.goto("/produits/projet-sur-mesure");
  await page.getByRole("radio", { name: "Signalétique" }).check();
  await page.getByLabel("Décrivez votre besoin").fill("Une enseigne lumineuse pour une pharmacie.");
  await page
    .getByRole("complementary", { name: "Votre demande" })
    .getByRole("button", { name: "Demander un devis" })
    .click();
  const contact = page.getByRole("form", { name: "Vos coordonnées" });
  await fillContact(contact, "E2E Sur mesure");
  await contact.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByRole("region", { name: "Demande envoyée" })).toBeVisible();

  expect(await storedQuote(page)).toMatchObject({
    source: "custom",
    quantity: 1,
    message: "Une enseigne lumineuse pour une pharmacie.",
  });
});

test("the contact form sends a request with its product", async ({ page }) => {
  await page.goto("/#contact");
  const form = page.getByRole("form", { name: "Demande de devis" });
  await form.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(form.getByText("Décrivez votre besoin.")).toBeVisible();

  await form.getByLabel("Nom et prénom").fill("E2E Contact");
  await form.getByLabel("Téléphone").fill("+216 24 909 906");
  await form.getByLabel("Produit").selectOption({ label: "Flyers" });
  await form.getByLabel("Votre besoin").fill("1000 flyers A5 pour un salon.");
  await form.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByRole("region", { name: "Demande envoyée" })).toBeVisible();

  const quote = await storedQuote(page);
  expect(quote).toMatchObject({
    source: "contact",
    phone: "+21624909906",
    email: null,
    message: "1000 flyers A5 pour un salon.",
    config: { product: "flyers" },
  });
  expect(quote.productId).not.toBeNull();
});

test("a bot filling the hidden field is answered but nothing is stored", async ({ page }) => {
  await page.goto("/#contact");
  const form = page.getByRole("form", { name: "Demande de devis" });
  await form.getByLabel("Nom et prénom").fill("E2E Robot");
  await form.getByLabel("Téléphone").fill("22500930");
  await form.getByLabel("Votre besoin").fill("Achetez nos liens");
  await form.locator('input[name="website"]').fill("https://spam.example", { force: true });
  await form.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByRole("region", { name: "Demande envoyée" })).toBeVisible();
  await expect(page.getByTestId("quote-reference")).toHaveCount(0);

  const stored = await db.select().from(quoteRequests).where(eq(quoteRequests.name, "E2E Robot"));
  expect(stored).toHaveLength(0);
});

test("an Arabic request gets an Arabic confirmation", async ({ page }) => {
  await page.goto("/ar/produits/flyers");
  await page
    .getByRole("complementary", { name: "طلبك" })
    .getByRole("button", { name: "اطلب عرض سعر" })
    .click();
  const contact = page.getByRole("form", { name: "معلومات الاتصال" });
  await contact.getByLabel("الاسم واللقب").fill("E2E عربي");
  await contact.getByLabel("الهاتف").fill("22500930");
  await contact.getByRole("button", { name: "أرسل طلبي" }).click();
  await expect(page.getByRole("region", { name: "تم إرسال طلبك" })).toBeVisible();
  expect(await storedQuote(page)).toMatchObject({ locale: "ar", source: "product" });
});
