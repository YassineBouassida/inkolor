import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { uploads } from "../db/schema.ts";
import { deleteFile } from "../lib/storage/local.ts";
import { removeE2eUploads } from "./cleanup.ts";

// <ProductForm> on the dev preview pages (/dev/formulaires/<slug>, kept in the E2E=1 build).
// What the form sends is shown as JSON under it.

async function sent(page: Page) {
  const text = await page.getByTestId("sent-values").textContent();
  return JSON.parse(text ?? "{}") as { values: Record<string, unknown>; quote: boolean };
}

test.afterAll(removeE2eUploads);

async function submit(page: Page) {
  await page
    .getByRole("complementary", { name: "Votre demande" })
    .getByRole("button", { name: "Demander un devis" })
    .click();
}

test.use({ viewport: { width: 1440, height: 900 } });

test("the defaults of a product submit as a quote request", async ({ page }) => {
  await page.goto("/dev/formulaires/cartes-de-visite");
  const box = page.getByRole("complementary", { name: "Votre demande" });
  await expect(box).toContainText("Standard 85 × 55 mm");
  await expect(box).toContainText("Sur devis");
  await expect(box.getByRole("button", { name: "Demander un devis" })).toBeVisible();

  await submit(page);
  const { values, quote } = await sent(page);
  expect(quote).toBe(true);
  expect(values.format).toEqual({ preset: "standard", wMm: 85, hMm: 55 });
  expect(values.quantity).toBe(500);
});

test("conditional fields appear and disappear", async ({ page }) => {
  await page.goto("/dev/formulaires/stickers-etiquettes");
  await page.getByRole("radio", { name: "Rond" }).check();
  await expect(page.getByLabel("Diamètre (mm)")).toBeVisible();
  await expect(page.getByLabel("Largeur (mm)")).toHaveCount(0);

  await page.getByRole("radio", { name: "Carré" }).check();
  await expect(page.getByLabel("Largeur (mm)")).toBeVisible();
  await expect(page.getByLabel("Diamètre (mm)")).toHaveCount(0);

  await submit(page);
  const { values } = await sent(page);
  expect(values).toHaveProperty("dimensions");
  expect(values).not.toHaveProperty("diameter");
});

test("a missing required field is reported and focused", async ({ page }) => {
  await page.goto("/dev/formulaires/covering-vehicule");
  await submit(page);
  await expect(page.getByText("Vérifiez les champs signalés en rouge.")).toBeVisible();
  await expect(page.getByLabel("Marque et modèle")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByTestId("sent-values")).toHaveCount(0);
  // The first invalid field in form order ("Véhicule") gets the focus.
  await expect(page.locator('[data-field="field-vehicle"] :focus')).toHaveCount(1);
});

test("a custom size is checked against the product's limits", async ({ page }) => {
  await page.goto("/dev/formulaires/cartes-de-visite");
  await page.getByRole("radio", { name: "Format personnalisé" }).check();
  await page.getByLabel("Largeur (mm)").fill("30");
  await page.getByLabel("Hauteur (mm)").fill("50");
  await submit(page);
  await expect(page.getByText("Minimum : 40 mm.")).toBeVisible();

  await page.getByLabel("Largeur (mm)").fill("90");
  await submit(page);
  const { values } = await sent(page);
  expect(values.format).toEqual({ preset: "custom", wMm: 90, hMm: 50 });
});

test("a cross-field rule shows the product's own message", async ({ page }) => {
  await page.goto("/dev/formulaires/brochures-catalogues");
  await page.getByRole("radio", { name: "Piqûre à cheval (agrafes)" }).check();
  await page.getByLabel("Nombre de pages").fill("18");
  await submit(page);
  await expect(
    page.getByText("En piqûre à cheval, le nombre de pages doit être un multiple de 4"),
  ).toBeVisible();
});

test("an option that forces a quote is named in the request box", async ({ page }) => {
  await page.goto("/dev/formulaires/cartes-de-visite");
  await page.getByRole("radio", { name: "Création graphique par notre équipe" }).check();
  const box = page.getByRole("complementary", { name: "Votre demande" });
  await expect(box).toContainText("Sur devis à cause de :");
  await expect(box).toContainText("Création graphique par notre équipe");
});

test("the form works right to left in Arabic", async ({ page }) => {
  await page.goto("/ar/dev/formulaires/cartes-de-visite");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const box = page.getByRole("complementary", { name: "طلبك" });
  await expect(box.getByRole("button", { name: "اطلب عرض سعر" })).toBeVisible();
  await expect(box.getByRole("button", { name: "الوجه" })).toHaveAttribute("aria-pressed", "true");
});

test("extra files are uploaded to private storage and sent as ids", async ({ page }) => {
  const name = `e2e-photo-${Date.now()}.png`;
  // 1×1 transparent PNG.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );
  await page.goto("/dev/formulaires/deco-murale");
  // The label opens the picker through our button; the input itself is hidden.
  await expect(page.getByRole("button", { name: "Photos du mur" })).toBeVisible();
  await page
    .getByTestId("field-wallPhotos-input")
    .setInputFiles({ name, mimeType: "image/png", buffer: png });
  await expect(page.getByRole("button", { name: `Retirer ${name}` })).toBeVisible();

  await submit(page);
  const { values } = await sent(page);
  const ids = values.wallPhotos as string[];
  expect(ids).toHaveLength(1);

  const [row] = await db.select().from(uploads).where(eq(uploads.id, ids[0]));
  expect(row).toMatchObject({ originalName: name, status: "uploaded", purpose: "photo" });
  await deleteFile(row.storageKey);
  await db.delete(uploads).where(eq(uploads.id, row.id));
});

test("the format preview follows the choices", async ({ page }) => {
  await page.goto("/dev/formulaires/cartes-de-visite");
  const preview = page
    .getByRole("complementary", { name: "Votre demande" })
    .getByRole("img", { name: /^Aperçu/ });
  await expect(preview).toHaveAccessibleName("Aperçu : 85 × 55 mm");
  await page.getByRole("radio", { name: "Portrait" }).check();
  await expect(preview).toHaveAccessibleName("Aperçu : 55 × 85 mm");
  await page.getByRole("radio", { name: "Carré 55 × 55 mm" }).check();
  await expect(preview).toHaveAccessibleName("Aperçu : 55 × 55 mm");

  await page.goto("/dev/formulaires/baches-banderoles");
  await expect(
    page.getByRole("complementary", { name: "Votre demande" }).getByText("Œillets"),
  ).toBeVisible();
});

test("a file with the wrong proportions is flagged in orange, not blocked", async ({ page }) => {
  await page.goto("/dev/formulaires/cartes-de-visite");
  const box = page.getByRole("complementary", { name: "Votre demande" });
  const image = (width: number, height: number) =>
    page.evaluate(
      ([w, h]) => {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        return canvas.toDataURL("image/png").split(",")[1];
      },
      [width, height],
    );
  const artwork = page.getByTestId("artwork-input");
  const tryFile = async (width: number, height: number) => {
    await artwork.setInputFiles({
      name: `e2e-${width}x${height}.png`,
      mimeType: "image/png",
      buffer: Buffer.from(await image(width, height), "base64"),
    });
    await expect(
      page.getByRole("button", { name: `Retirer e2e-${width}x${height}.png` }),
    ).toBeVisible();
  };

  // 89 × 59 mm: the card with its 2 mm bleed.
  await tryFile(890, 590);
  await expect(box.locator("image")).toHaveCount(1);
  await expect(box.getByText(/Les proportions du fichier/)).toHaveCount(0);

  await page.getByRole("button", { name: "Retirer e2e-890x590.png" }).click();
  await tryFile(600, 600);
  await expect(box.getByText(/Les proportions du fichier/)).toBeVisible();
  await expect(page.getByText("Proportions différentes du format")).toBeVisible();
  await submit(page);
  const { artwork: sentFiles } = (await sent(page)) as unknown as { artwork: { id: string }[] };
  expect(sentFiles).toHaveLength(1);
});

test("on a phone the request bar stays reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dev/formulaires/baches-banderoles");
  await expect(page.getByRole("complementary", { name: "Votre demande" })).toBeHidden();
  await page.getByRole("button", { name: "Demander un devis" }).click();
  const { values } = await sent(page);
  expect(values.dimensions).toEqual({ w: 300, h: 100 });
});
