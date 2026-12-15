import { expect, test } from "@playwright/test";

// /produits and the product pages (docs/PLAN.md P1.8). Until P1.10 a request is sent on WhatsApp.

test.use({ viewport: { width: 1440, height: 900 } });

test("/produits lists the products by category", async ({ page }) => {
  const response = await page.goto("/produits");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nos produits");
  const papeterie = page.getByRole("region", { name: "Papeterie & cartes" });
  await papeterie.getByRole("link", { name: /Cartes de visite/ }).click();
  await expect(page).toHaveURL(/\/produits\/cartes-de-visite$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cartes de visite");
});

test("a product page: breadcrumb, form, file rules and questions", async ({ page }) => {
  await page.goto("/produits/cartes-de-visite");
  const breadcrumb = page.getByRole("navigation", { name: "Fil d'Ariane" });
  await expect(breadcrumb.getByRole("link", { name: "Produits" })).toHaveAttribute(
    "href",
    "/produits",
  );
  await expect(page.getByRole("form", { name: "Configurer : Cartes de visite" })).toBeVisible();
  await page.getByText("Quel fichier dois-je envoyer ?").click();
  await expect(page.getByText(/Cartes de visite : fonds perdus \d+ mm/)).toBeVisible();
});

test("submitting asks for contact details, with the request in plain words", async ({ page }) => {
  await page.goto("/produits/cartes-de-visite");
  await page.getByRole("checkbox", { name: "Coins arrondis" }).check();
  await page
    .getByRole("complementary", { name: "Votre demande" })
    .getByRole("button", { name: "Demander un devis" })
    .click();

  // Sending is covered by quote.spec.ts.
  const contact = page.getByRole("form", { name: "Vos coordonnées" });
  await expect(contact.getByRole("heading")).toBeFocused();
  await expect(contact).toContainText("Standard 85 × 55 mm");
  await expect(contact).toContainText("Coins arrondis");

  // Back to the form, with the same choices.
  await contact.getByRole("button", { name: "Modifier ma demande" }).click();
  await expect(page.getByRole("checkbox", { name: "Coins arrondis" })).toBeChecked();
});

test("a product with a 3D configurator links to it", async ({ page }) => {
  await page.goto("/produits/packaging-sur-mesure");
  await expect(page.getByRole("link", { name: "Ouvrir le configurateur 3D" })).toHaveAttribute(
    "href",
    "/sur-mesure/boites",
  );
  await page.goto("/ar/produits/plv-presentoirs");
  await expect(
    page.getByRole("link", { name: "افتح أداة التصميم ثلاثية الأبعاد" }),
  ).toHaveAttribute("href", "/ar/sur-mesure/presentoir");
});

test("the Arabic product page is translated", async ({ page }) => {
  await page.goto("/ar/produits/cartes-de-visite");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("بطاقات الزيارة");
  await expect(page.getByRole("navigation", { name: "مسار التنقل" })).toContainText("المنتجات");
});

test("an unknown product is a real 404 from the first request", async ({ request }) => {
  const stamp = Date.now();
  for (const path of [`/produits/inconnu-${stamp}`, `/ar/produits/inconnu-${stamp}`]) {
    expect((await request.get(path)).status()).toBe(404);
  }
});
