import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { uploads } from "../db/schema.ts";
import { removeE2eUploads } from "./cleanup.ts";

// The floor display configurator /sur-mesure/presentoir (docs/PLAN.md P2.6): eight steps, the
// 3D from flat to assembled, a picture per face with its PDF template, the dimensioned plan, the
// configuration in the URL, and the phone layout.

test.use({
  viewport: { width: 1440, height: 1000 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});
test.afterAll(removeE2eUploads);
// Three.js loads after the page (next/dynamic): longer on a cold dev server.
const canvasTimeout = { timeout: 15_000 };

const steps = (page: Page) => page.getByRole("group", { name: "Étapes de la configuration" });

const logo = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#6c1878"/></svg>`,
);

test("configure a display, share it by its URL, and reopen it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/sur-mesure/presentoir");
  await expect(
    page.getByRole("heading", { level: 1, name: "Configurez votre présentoir" }),
  ).toBeVisible();
  const viewer = page.getByRole("region", { name: "Aperçu du présentoir" });
  await expect(viewer.locator("canvas")).toBeVisible(canvasTimeout);
  const column = steps(page);

  // Sizes: typed (checked when left) and kept within the ranges.
  const height = column.getByRole("spinbutton", { name: "Hauteur totale" });
  await height.fill("999");
  await height.press("Enter");
  await expect(height).toHaveValue("200");
  await height.fill("180");
  await height.press("Enter");
  await column.getByText("Droit", { exact: true }).first().click();
  await column.getByText("Descendant vers l'avant").click();

  // Shelves: five, then a fixed spacing; tilted.
  const count = column.getByRole("spinbutton", { name: "Nombre d'étages" });
  await count.fill("5");
  await count.press("Enter");
  await expect(column.getByText(/^Étages à .* cm du sol\.$/)).toBeVisible();
  await column.getByText("Espacement fixe").click();
  await expect(column.getByRole("spinbutton", { name: "Espace entre deux étages" })).toBeVisible();
  await column.getByText("Inclinés vers l'avant").click();

  // Base, load advice, colour.
  await column.getByText("Socle renforcé").click();
  await column.getByLabel("Poids prévu par étage").fill("8");
  await expect(
    column.getByText("Carton double cannelure conseillé pour cette charge."),
  ).toBeVisible();
  await column.getByText("Impression quadri totale").click();

  // The 3D goes flat and back.
  const slider = viewer.getByRole("slider");
  await slider.fill("0");
  await expect(slider).toHaveAttribute("aria-valuetext", "À plat");
  await slider.fill("1");

  // A picture on the header, stored with its face.
  const name = `e2e-fronton-${Date.now()}.svg`;
  await page
    .locator('input[data-face="fronton"]')
    .setInputFiles({ name, mimeType: "image/svg+xml", buffer: logo });
  await expect(page.getByRole("region", { name: "Placement : Fronton" })).toBeVisible();
  await expect(page.getByText(`${name} · reçu`)).toBeVisible();
  const [row] = await db.select().from(uploads).where(eq(uploads.originalName, name));
  expect(row).toMatchObject({ purpose: "artwork", face: "fronton", status: "uploaded" });

  // Its PDF template, made in the browser.
  const template = page.waitForEvent("download");
  await column.getByRole("button", { name: "Gabarit Fronton" }).click();
  const pdf = await template;
  expect(pdf.suggestedFilename()).toBe("gabarit-fronton.pdf");
  expect((await readFile((await pdf.path()) ?? "")).subarray(0, 5).toString()).toBe("%PDF-");

  // The dimensioned plan.
  await viewer.getByRole("tab", { name: "Plan coté" }).click();
  await expect(viewer.getByRole("img", { name: /Plan coté du présentoir/ })).toBeVisible();
  const plan = page.waitForEvent("download");
  await viewer.getByRole("link", { name: "Télécharger le plan (SVG)" }).click();
  const svg = await readFile((await (await plan).path()) ?? "", "utf8");
  expect(svg).toContain('<g id="front">');
  expect(svg).toContain(">180 cm<");

  // The link reopens the same configuration (not the pictures).
  await expect(page).toHaveURL(/\?c=/);
  await page.waitForTimeout(400);
  await page.goto(page.url());
  const again = steps(page);
  await expect(again.getByRole("spinbutton", { name: "Hauteur totale" })).toHaveValue("180");
  await expect(again.getByRole("spinbutton", { name: "Nombre d'étages" })).toHaveValue("5");
  await expect(again.getByRole("radio", { name: /Impression quadri totale/ })).toBeChecked();
  await expect(again.getByRole("radio", { name: /Inclinés vers l'avant/ })).toBeChecked();
  await expect(again.getByLabel("Poids prévu par étage")).toHaveValue("8");
  expect(errors).toEqual([]);
});

test("a mangled link starts from the defaults", async ({ page }) => {
  await page.goto("/sur-mesure/presentoir?c=%7Bnot-base64");
  await expect(steps(page).getByRole("spinbutton", { name: "Hauteur totale" })).toHaveValue("160");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("steps open one at a time, the bar leads to the request", async ({ page }) => {
    await page.goto("/sur-mesure/presentoir");
    const column = steps(page);
    await expect(page.locator("canvas")).toBeVisible(canvasTimeout);
    const shelves = column.getByRole("button", { name: /Étages/ });
    await expect(shelves).toHaveAttribute("aria-expanded", "false");
    await column.getByRole("button", { name: "Continuer" }).click();
    await expect(shelves).toHaveAttribute("aria-expanded", "true");
    await page
      .getByRole("region", { name: "Prix de votre présentoir" })
      .getByRole("button")
      .click();
    await expect(column.getByRole("button", { name: /Vos coordonnées/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(column.getByLabel("Adresse de livraison")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });

  test("the Arabic configurator is right to left", async ({ page }) => {
    await page.goto("/ar/sur-mesure/presentoir");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "صمّم رف العرض" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});
