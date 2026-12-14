import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { PDFDocument, rgb } from "pdf-lib";
import { db } from "../db/index.ts";
import { uploads } from "../db/schema.ts";
import { removeE2eUploads } from "./cleanup.ts";

// Artwork on each face of a box (docs/PLAN.md P2.4) on /dev/boites: print zones, a file per face
// stored privately with its face, placed on the 2D preview and painted on the 3D box.

test.use({
  viewport: { width: 1440, height: 1000 },
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});
test.afterAll(removeE2eUploads);

const logo = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#6c1878"/><text x="200" y="130" font-size="90" fill="#fff" text-anchor="middle">F</text></svg>`,
);

async function onePagePdf() {
  const document = await PDFDocument.create();
  const page = document.addPage([300, 300]);
  page.drawRectangle({ x: 0, y: 0, width: 300, height: 300, color: rgb(0.9, 0.4, 0) });
  return Buffer.from(await document.save());
}

test("a picture per face: zones, upload, placement and the 3D box", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/dev/boites");
  await page.waitForLoadState("networkidle");
  const viewer = page.getByRole("region", { name: "Aperçu de la boîte" });
  const canvas = viewer.locator("canvas");
  await expect(canvas).toBeVisible();
  await viewer.getByRole("button", { name: "Face avant", exact: true }).click();
  await page.waitForTimeout(800);
  const plain = await canvas.screenshot();

  // The front is ticked to start with; its file goes up with its face.
  const front = page.getByRole("checkbox", { name: /^Face avant/ });
  await expect(front).toBeChecked();
  const name = `e2e-face-${Date.now()}.svg`;
  await page
    .locator('input[data-face="front"]')
    .setInputFiles({ name, mimeType: "image/svg+xml", buffer: logo });
  const editor = page.getByRole("region", { name: "Placement : Face avant" });
  await expect(editor).toBeVisible();
  await expect(page.getByText(`${name} · reçu`)).toBeVisible();
  const [row] = await db.select().from(uploads).where(eq(uploads.originalName, name));
  expect(row).toMatchObject({ purpose: "artwork", face: "front", status: "uploaded" });

  // The 3D front now shows it.
  await page.waitForTimeout(800);
  expect((await canvas.screenshot()).equals(plain)).toBe(false);

  // Size, turns, keyboard moves, fill and centre.
  const picture = editor.getByRole("button", { name: /^Visuel/ });
  const size = editor.getByRole("slider");
  await size.fill("40");
  await expect(size).toHaveAttribute("aria-valuetext", "40 % de la largeur");
  await editor.getByRole("button", { name: "Tourner à droite" }).click();
  await expect(picture).toHaveAttribute("style", /rotate\(90deg\)/);
  const left = await picture.evaluate((element) => element.style.left);
  await picture.focus();
  await page.keyboard.press("Shift+ArrowRight");
  expect(await picture.evaluate((element) => element.style.left)).not.toBe(left);
  await editor.getByRole("button", { name: "Remplir la face" }).click();
  expect(Number(await size.inputValue())).toBeGreaterThanOrEqual(100);
  await editor.getByRole("button", { name: "Centrer" }).click();
  await expect(picture).toHaveAttribute("style", /rotate\(90deg\)/);

  // A PDF on the top: its first page through pdf.js.
  await page.getByRole("checkbox", { name: /^Dessus/ }).check();
  await page.locator('input[data-face="top"]').setInputFiles({
    name: `e2e-face-${Date.now()}.pdf`,
    mimeType: "application/pdf",
    buffer: await onePagePdf(),
  });
  const top = page.getByRole("region", { name: "Placement : Dessus" });
  // pdf.js loads its worker and renders the page first: slower on a busy run.
  await expect(top.locator("img")).toHaveAttribute("src", /^blob:/, { timeout: 15_000 });
  await top.getByRole("button", { name: "Retirer le visuel" }).click();
  await expect(page.getByRole("button", { name: "Ajouter un visuel : Dessus" })).toBeVisible();

  // Unticking a zone takes it off the box.
  await page.getByRole("button", { name: "Placer le visuel : Face avant", exact: true }).click();
  await expect(editor).toBeVisible();
  await front.uncheck();
  await expect(editor).toHaveCount(0);

  // A file the face can't show is refused before any upload.
  await front.check();
  await page
    .locator('input[data-face="front"]')
    .setInputFiles({ name: "e2e-face.eps", mimeType: "application/postscript", buffer: logo });
  await expect(page.getByRole("status").filter({ hasText: "n'est pas accepté" })).toHaveCount(1);
  expect(errors).toEqual([]);
});
