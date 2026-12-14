import { expect, test } from "@playwright/test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/index.ts";
import { auditLog, configModels, configSizes } from "../db/schema.ts";
import { encodeConfig, normalize, type BoxCatalogModel } from "../lib/box-config/config.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Configurateur in the back office (docs/PLAN.md P2.8). Business data is never left changed:
// the size used here is the test's own (555 × 333 × 111 on the mailer), deleted afterwards with
// its journal lines; the display model is switched back on; invalid forms save nothing.

test.use({ viewport: { width: 1440, height: 1000 } });
const admin = testUser("admin", "E2E Admin configurateur");
const staff = testUser("staff", "E2E Staff configurateur");
const size = { modelId: "mailer-0427", lengthMm: 555, widthMm: 333, heightMm: 111 };

async function removeTestSize() {
  await db
    .delete(configSizes)
    .where(
      and(
        eq(configSizes.modelId, size.modelId),
        eq(configSizes.lengthMm, size.lengthMm),
        eq(configSizes.widthMm, size.widthMm),
        eq(configSizes.heightMm, size.heightMm),
      ),
    );
}

test.beforeAll(async () => {
  await removeTestSize();
  await createUsers(admin, staff);
});
test.afterAll(async () => {
  await removeTestSize();
  await db.update(configModels).set({ enabled: true }).where(eq(configModels.id, "presentoir-sol"));
  await db.delete(auditLog).where(inArray(auditLog.userId, [admin.id, staff.id]));
  await removeUsers(admin, staff);
});

test("staff can't open the Configurateur", async ({ page }) => {
  await loginAs(page, staff);
  await expect(page.getByRole("link", { name: "Configurateur" })).toHaveCount(0);
  await page.goto("/admin/configurateur");
  await expect(page.getByRole("heading", { name: "Configurateur" })).toHaveCount(0);
});

test("invalid settings are refused and nothing is saved", async ({ page }) => {
  const [before] = await db.select().from(configModels).where(eq(configModels.id, size.modelId));
  await loginAs(page, admin, "/admin/configurateur");
  const mailer = page.locator("section").filter({ hasText: "Boîte d'expédition à rabat" }).first();
  await mailer.getByLabel("Longueur min").fill("700");
  await mailer.getByRole("button", { name: "Enregistrer les limites et quantités" }).click();
  await expect(mailer.getByText(/Longueur : nombres entiers de 10 à 3000 mm/)).toBeVisible();

  const print = page.getByRole("region", { name: "Impression et prix" });
  await print.getByLabel("Sérigraphie, par pièce").fill("abc");
  await print.getByRole("button", { name: "Enregistrer les prix d'impression" }).click();
  await expect(print.getByText(/Un prix n'est pas lisible/)).toBeVisible();

  const display = page.locator("section").filter({ hasText: "Plages proposées" }).first();
  await display.getByLabel("Hauteur totale (cm) · Par défaut").fill("999");
  await display.getByRole("button", { name: "Enregistrer les plages" }).click();
  await expect(display.getByText(/Hauteur totale \(cm\) : le minimum/)).toBeVisible();

  const [after] = await db.select().from(configModels).where(eq(configModels.id, size.modelId));
  expect(after.version).toBe(before.version);
  expect(after.options).toEqual(before.options);
});

test("a standard size gets a price, shows it on the site, and goes off sale", async ({ page }) => {
  await loginAs(page, admin, "/admin/configurateur");
  const mailer = page.locator("section").filter({ hasText: "Boîte d'expédition à rabat" }).first();
  const added = mailer.getByRole("form", { name: "Taille Nouvelle taille" });
  await added.getByLabel("L", { exact: true }).fill("555");
  await added.getByLabel("l", { exact: true }).fill("333");
  await added.getByLabel("h", { exact: true }).fill("111");
  await added.getByLabel("Prix brun").fill("1,250");
  await added.getByRole("button", { name: "Ajouter une taille" }).click();
  const row = mailer.getByRole("form", { name: "Taille 555 × 333 × 111" });
  await expect(row).toBeVisible();

  // The same size twice is refused.
  const again = mailer.getByRole("form", { name: "Taille Nouvelle taille" });
  await again.getByLabel("L", { exact: true }).fill("555");
  await again.getByLabel("l", { exact: true }).fill("333");
  await again.getByLabel("h", { exact: true }).fill("111");
  await again.getByRole("button", { name: "Ajouter une taille" }).click();
  await expect(
    again.getByText("La taille 555 × 333 × 111 existe déjà pour ce modèle."),
  ).toBeVisible();

  // On the site: 1,250 HT a piece, 1,488 TTC (19 %), right away.
  const [model] = await db.select().from(configModels).where(eq(configModels.id, size.modelId));
  const catalog = {
    ...(model.options as Omit<BoxCatalogModel, "id" | "version" | "name" | "sizes">),
    id: model.id,
    version: model.version,
    name: model.name,
    sizes: [],
  } as BoxCatalogModel;
  const c = encodeConfig(
    normalize({ model: model.id, size: { L: 555, W: 333, H: 111 }, qty: 100 }, [catalog], []),
  );
  await page.goto(`/sur-mesure/boites?c=${c}`);
  await expect(page.getByTestId("unit-price")).toHaveText(/1,488 DT/);

  // Off sale: gone from the configurator (a link to it becomes a custom size, on quote).
  await page.goto("/admin/configurateur");
  await row.getByRole("button", { name: "Retirer de la vente" }).click();
  await expect(row.getByText("Hors vente")).toBeVisible();
  await page.goto(`/sur-mesure/boites?c=${c}`);
  await expect(page.getByTestId("unit-price")).toHaveText("Sur devis");
});

test("a model switched off leaves the site, and comes back", async ({ page }) => {
  await loginAs(page, admin, "/admin/configurateur");
  await page.getByRole("switch", { name: "Désactiver Présentoir de sol en carton" }).click();
  await expect(
    page.getByRole("switch", { name: "Activer Présentoir de sol en carton" }),
  ).toBeVisible();
  // Said plainly, with the way to the custom-project form.
  await page.goto("/sur-mesure/presentoir");
  await expect(
    page.getByText("Ce configurateur n’est pas disponible pour le moment.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Décrire mon projet" })).toHaveAttribute(
    "href",
    "/sur-mesure#projet",
  );
  await page.goto("/admin/configurateur");
  await page.getByRole("switch", { name: "Activer Présentoir de sol en carton" }).click();
  await expect(
    page.getByRole("switch", { name: "Désactiver Présentoir de sol en carton" }),
  ).toBeVisible();
  await page.goto("/sur-mesure/presentoir");
  await expect(
    page.getByRole("heading", { level: 1, name: "Configurez votre présentoir" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Étapes de la configuration" })).toBeVisible();
});
