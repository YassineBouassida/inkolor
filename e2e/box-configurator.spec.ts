import { expect, test } from "@playwright/test";

// The box configurator /sur-mesure/boites (docs/PLAN.md P2.5): seven steps, live price or
// "Sur devis", the configuration in the URL, and the phone layout. Prices are the shop's: the
// tests only rely on custom sizes, which are always "Sur devis".

test.use({
  viewport: { width: 1440, height: 1000 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});
// Three.js loads after the page (next/dynamic): longer on a cold dev server.
const canvasTimeout = { timeout: 15_000 };

const steps = (page: import("@playwright/test").Page) =>
  page.getByRole("group", { name: "Étapes de la configuration" });

test("configure a box, share it by its URL, and reopen it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/sur-mesure/boites");
  await expect(
    page.getByRole("heading", { level: 1, name: "Configurez votre boîte" }),
  ).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible(canvasTimeout);
  const column = steps(page);

  // Step 1: a standard size; the URL follows.
  await column.getByRole("radio", { name: /200 × 150 × 60 mm/ }).check({ force: true });
  await expect(page).toHaveURL(/\?c=/);
  // Filters and search narrow the sizes.
  const sizes = column.getByRole("group", { name: "Tailles standard" });
  await column.getByRole("button", { name: "Vêtements" }).click();
  await expect(sizes.getByRole("radio")).toHaveCount(2);
  await column.getByRole("button", { name: "Toutes" }).click();
  await column.getByRole("searchbox").fill("bougies");
  await expect(sizes.getByRole("radio")).toHaveCount(1);
  await column.getByRole("searchbox").fill("");

  // Step 2: packs of 50.
  await column.getByRole("button", { name: "Ajouter un pack" }).click();
  await expect(column.getByText("3 packs de 50 pièces")).toBeVisible();
  await column.getByLabel("Nombre de pièces").fill("170");
  await column.getByLabel("Nombre de pièces").press("Enter");
  await expect(column.getByLabel("Nombre de pièces")).toHaveValue("200");

  // Steps 4–5: no print type until a zone is ticked.
  const firstPrint = column.getByRole("radio", { name: /Sérigraphie 1 couleur/ });
  await expect(firstPrint).toBeDisabled();
  await column.getByRole("checkbox", { name: "Face avant" }).check();
  await column.getByRole("checkbox", { name: "Dessus" }).check();
  await expect(firstPrint).toBeEnabled();
  await firstPrint.check({ force: true });
  await expect(page.getByText("2 faces imprimées").first()).toBeVisible();
  // Step 6 lists the ticked faces for their files.
  await expect(
    column.getByRole("button", { name: "Ajouter un visuel : Face avant" }),
  ).toBeVisible();
  await column.getByRole("checkbox", { name: /Je n'ai pas de visuel/ }).check();

  // The link reopens the same configuration.
  await page.waitForTimeout(400);
  const url = page.url();
  await page.goto(url);
  const again = steps(page);
  await expect(again.getByRole("radio", { name: /200 × 150 × 60 mm/ })).toBeChecked();
  await expect(again.getByLabel("Nombre de pièces")).toHaveValue("200");
  await expect(again.getByRole("checkbox", { name: "Face avant" })).toBeChecked();
  await expect(again.getByRole("radio", { name: /Sérigraphie 1 couleur/ })).toBeChecked();
  await expect(again.getByRole("checkbox", { name: /Je n'ai pas de visuel/ })).toBeChecked();

  // Another model: its own sizes and packs; the zones it has stay ticked.
  await page.getByRole("button", { name: /Caisse américaine/ }).click();
  await expect(again.getByRole("radio", { name: /300 × 200 × 200 mm/ })).toBeChecked();
  await expect(again.getByLabel("Nombre de pièces")).toHaveValue("50");
  await expect(again.getByRole("checkbox", { name: "Face avant" })).toBeChecked();
  expect(errors).toEqual([]);
});

test("a custom size is checked and always priced on quote", async ({ page }) => {
  await page.goto("/sur-mesure/boites");
  const column = steps(page);
  await column.getByText("Taille personnalisée (sur devis)").click();
  const length = column.getByRole("spinbutton", { name: "Longueur" });
  await length.fill("5");
  await column.getByRole("button", { name: "Appliquer cette taille" }).click();
  await expect(column.getByRole("alert")).toHaveText("Longueur : entre 80 et 600 mm.");
  await expect(length).toHaveAttribute("aria-invalid", "true");

  await length.fill("180");
  await column.getByRole("spinbutton", { name: "Largeur" }).fill("120");
  await column.getByRole("spinbutton", { name: "Hauteur" }).fill("70");
  await column.getByRole("button", { name: "Appliquer cette taille" }).click();
  await expect(page.getByText("Taille personnalisée", { exact: true })).toBeVisible();
  await expect(page.getByTestId("unit-price")).toHaveText("Sur devis");
  await expect(page.getByTestId("total-ttc")).toHaveText("Sur devis");
  await expect(column.getByText("Taille personnalisée : prix sur devis.")).toBeVisible();
});

test("trouver ma boîte suggests the standard sizes a product fits in", async ({ page }) => {
  await page.goto("/sur-mesure/boites");
  const column = steps(page);
  await column.getByText("Trouver la boîte pour mon produit").click();
  const find = column.locator("details").filter({ hasText: "Trouver la boîte" });
  await find.getByRole("spinbutton", { name: "Longueur" }).fill("140");
  await find.getByRole("spinbutton", { name: "Largeur" }).fill("90");
  await find.getByRole("spinbutton", { name: "Hauteur" }).fill("40");
  await find.getByRole("button", { name: "Chercher" }).click();
  // 150 × 100 × 50 needed with 5 mm on each side: that size fits exactly, the next ones too.
  await expect(find.getByRole("button", { name: /150 × 100 × 50 mm/ })).toBeVisible();
  await find.getByRole("button", { name: /Choisir .*200 × 150 × 60 mm/ }).click();
  await expect(column.getByRole("radio", { name: /200 × 150 × 60 mm/ })).toBeChecked();

  // Too big for any standard size: offered as a custom size.
  await find.getByRole("spinbutton", { name: "Longueur" }).fill("500");
  await find.getByRole("button", { name: "Chercher" }).click();
  await expect(find.getByText("Aucune taille standard ne convient.")).toBeVisible();
  await find.getByRole("button", { name: /sur mesure$/ }).click();
  await expect(page.getByTestId("unit-price")).toHaveText("Sur devis");
});

test("a mangled link starts from the defaults", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/sur-mesure/boites?c=%7Bnot-base64");
  await expect(steps(page).getByRole("radio", { name: /150 × 100 × 50 mm/ })).toBeChecked();
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("steps open one at a time, the price bar leads to the request", async ({ page }) => {
    await page.goto("/sur-mesure/boites");
    const column = steps(page);
    await expect(page.locator("canvas")).toBeVisible(canvasTimeout);
    const quantity = column.getByRole("button", { name: /Quantité/ });
    await expect(quantity).toHaveAttribute("aria-expanded", "false");
    await column.getByRole("button", { name: "Continuer" }).click();
    await expect(quantity).toHaveAttribute("aria-expanded", "true");
    await expect(column.getByLabel("Nombre de pièces")).toBeVisible();

    await page.getByRole("region", { name: "Prix de votre boîte" }).getByRole("button").click();
    await expect(column.getByRole("button", { name: /Vos coordonnées/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(column.getByRole("link", { name: "Continuer sur WhatsApp" })).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\//,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });

  test("the Arabic configurator is right to left", async ({ page }) => {
    await page.goto("/ar/sur-mesure/boites");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "صمّم علبتك" })).toBeVisible();
    await expect(page.getByRole("button", { name: /علبة شحن بغطاء/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});
