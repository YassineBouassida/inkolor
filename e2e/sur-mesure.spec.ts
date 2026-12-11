import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { quoteRequests } from "../db/schema.ts";
import { removeE2eQuotes } from "./cleanup.ts";

// /sur-mesure, first version (docs/PLAN.md P1.11): the configurators are announced, the custom-job
// form takes the requests meanwhile.

test.use({ viewport: { width: 1440, height: 900 } });
test.afterAll(removeE2eQuotes);

test("the page presents the configurators as coming soon", async ({ page }) => {
  const response = await page.goto("/sur-mesure");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Solutions sur mesure");
  await expect(page.getByRole("navigation", { name: "Fil d'Ariane" })).toContainText("Sur mesure");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(nav.getByRole("link", { name: "Sur mesure" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  const chooser = page.locator("#configurateurs");
  for (const title of ["Boîtes & caisses", "Présentoir de sol"]) {
    const card = chooser.getByRole("link", { name: new RegExp(title) });
    await expect(card).toContainText("Bientôt");
    await expect(card).toHaveAttribute("href", "#projet");
  }
  await expect(chooser.getByRole("link", { name: /Un autre projet/ })).toContainText(
    "Décrire mon projet",
  );
});

test("the custom-job form on the page sends a custom request", async ({ page }) => {
  await page.goto("/sur-mesure");
  await page.getByRole("link", { name: "Décrire un projet" }).click();
  await expect(page).toHaveURL(/#projet$/);

  const project = page.locator("#projet");
  await project.getByRole("radio", { name: "PLV / présentoir" }).check();
  await project
    .getByLabel("Décrivez votre besoin")
    .fill("Un présentoir de comptoir pour 12 flacons.");
  await project.getByRole("button", { name: "Demander un devis" }).click();

  const contact = project.getByRole("form", { name: "Vos coordonnées" });
  await contact.getByLabel("Nom et prénom").fill("E2E Page sur mesure");
  await contact.getByLabel("Téléphone").fill("22500930");
  await contact.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(project.getByRole("region", { name: "Demande envoyée" })).toBeVisible();

  const [quote] = await db
    .select()
    .from(quoteRequests)
    .where(eq(quoteRequests.name, "E2E Page sur mesure"));
  expect(quote).toMatchObject({ source: "custom" });
});

test("the Arabic page is translated", async ({ page }) => {
  await page.goto("/ar/sur-mesure");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("حلول حسب الطلب");
  await expect(page.locator("#configurateurs")).toContainText("قريبًا");
});
