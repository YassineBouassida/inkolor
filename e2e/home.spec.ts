import { expect, test } from "@playwright/test";

test("home page renders in French by default, left to right", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page).toHaveTitle("INK'OLORS · Imprimerie à Sfax | Offset, numérique, packaging");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Imprimez vos idées, de la carte de visite au covering.",
  );
});

test("/ar renders in Arabic, right to left", async ({ page }) => {
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "اطبع أفكارك، من بطاقة الزيارة إلى تغليف المركبات.",
  );
});

test("the home page has every section of docs/LANDING.md", async ({ page }) => {
  await page.goto("/");
  for (const title of [
    "Ce que nous imprimons",
    "Votre packaging et vos présentoirs, conçus en 3D",
    "Produits populaires",
    "Nos réalisations",
    "Comment ça marche",
    "Un atelier équipé, de l'impression à la finition",
    "Questions fréquentes",
    "Parlons de votre projet",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
  }
});

test("only work the client approved is shown", async ({ page }) => {
  await page.goto("/");
  // Approved in seed/portfolio.json.
  await expect(page.getByRole("img", { name: /stickers ronds INK'OLORS/ }).first()).toBeVisible();
  // Not approved yet (PLAN.md open question 3).
  await expect(page.getByRole("img", { name: /Terra Delyssa/ })).toHaveCount(0);
  await expect(page.getByRole("img", { name: /Iveco/ })).toHaveCount(0);
});

test("no price is invented: every popular product says Sur devis", async ({ page }) => {
  await page.goto("/");
  const products = page.locator("#produits");
  await expect(products.getByRole("listitem")).toHaveCount(8);
  await expect(products.getByText("Sur devis")).toHaveCount(8);
  await expect(products).not.toContainText("DT");
});

test("a portfolio photo opens full size and closes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Agrandir : Stickers ronds avec dorure" }).click();
  const dialog = page.getByRole("dialog", { name: "Stickers ronds avec dorure" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("dorure à chaud");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("FAQ answers open, placeholders stay visible", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Quels sont les délais ?").click();
  await expect(page.getByText("[À confirmer par l'atelier]")).toBeVisible();
});

test("the contact form lists the products and can be sent", async ({ page }) => {
  // Sending is covered by quote.spec.ts.
  await page.goto("/");
  const form = page.getByRole("form", { name: "Demande de devis" });
  await expect(form.getByLabel("Nom et prénom")).toBeVisible();
  await expect(form.getByLabel("Produit")).toContainText("Cartes de visite");
  await expect(form.getByRole("button", { name: "Envoyer ma demande" })).toBeEnabled();
});

test("search engines get the LocalBusiness data", async ({ page }) => {
  await page.goto("/");
  const json = await page.locator('script[type="application/ld+json"]').textContent();
  const data = JSON.parse(json ?? "{}");
  expect(data["@type"]).toBe("LocalBusiness");
  expect(data.telephone).toEqual(["+21622500930", "+21624909906"]);
  expect(data.address.addressLocality).toBe("Sfax");
});

test("the language switch goes from French to Arabic and back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "العربية" }).click();
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await page.getByRole("link", { name: "FR" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("/fr redirects to the unprefixed URL", async ({ page }) => {
  await page.goto("/fr");
  await expect(page).toHaveURL(/:\d+\/$/);
});

test("unknown paths show the localized 404", async ({ page }) => {
  let res = await page.goto("/nexiste-pas");
  expect(res?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page introuvable");

  res = await page.goto("/ar/nexiste-pas");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("الصفحة غير موجودة");
});
