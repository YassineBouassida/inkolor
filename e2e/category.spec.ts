import { expect, test } from "@playwright/test";
import { portfolioVisibility } from "./portfolio-data.ts";

// Category landing pages (docs/LANDING.md): /packaging, /grand-format, /etiquettes, /impression.

const pages = [
  { path: "/packaging", h1: "Packaging personnalisé à Sfax" },
  { path: "/grand-format", h1: "Grand format, covering et habillage" },
  { path: "/etiquettes", h1: "Étiquettes et stickers sur mesure" },
  { path: "/impression", h1: "Impression offset et numérique" },
];

for (const { path, h1 } of pages) {
  test(`${path} renders with its breadcrumb and contact band`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
    await expect(page.getByRole("navigation", { name: "Fil d'Ariane" })).toContainText("Accueil");
    await expect(page.getByRole("link", { name: "Demander un devis" }).last()).toBeVisible();
  });
}

test("an unknown page is a real 404 from the first request", async ({ request }) => {
  // Fresh paths, so nothing is cached yet.
  const stamp = Date.now();
  for (const path of [`/inconnu-${stamp}`, `/ar/inconnu-${stamp}`]) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

test("the header marks the current category", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/packaging");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(nav.getByRole("link", { name: "Packaging" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("packaging shows the box types of the packaging form", async ({ page }) => {
  await page.goto("/packaging");
  const cards = page.locator("#produits").getByRole("listitem");
  await expect(cards).toHaveCount(5);
  await expect(cards.first()).toContainText("Étui (bouteille, flacon, cosmétique)");
  await expect(cards.first().getByRole("link")).toHaveAttribute(
    "href",
    "/produits/packaging-sur-mesure",
  );
  // Packaging work that isn't approved (or is archived) never shows.
  const { hidden } = await portfolioVisibility();
  for (const alt of hidden) {
    await expect(page.getByRole("img", { name: alt, exact: true })).toHaveCount(0);
  }
});

test("the file answer comes from the products' artwork rules", async ({ page }) => {
  await page.goto("/etiquettes");
  await page.getByText("Quel fichier dois-je envoyer ?").click();
  await expect(
    page.getByText(
      "Stickers & étiquettes : fonds perdus 2 mm, marge de sécurité 2 mm, 300 dpi minimum.",
    ),
  ).toBeVisible();
  await expect(page.getByText("ajoutez un tracé de découpe vectoriel.")).toBeVisible();
});

test("the Arabic page is right to left with Arabic product names", async ({ page }) => {
  await page.goto("/ar/impression");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("طباعة أوفست ورقمية");
  await expect(page.locator("#produits")).toContainText("بطاقات الزيارة");
});
