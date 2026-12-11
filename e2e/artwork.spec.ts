import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { db } from "../db/index.ts";
import { uploads } from "../db/schema.ts";
import { removeE2eUploads } from "./uploads.ts";

// Print files on a product page (docs/PRODUCT-FORMS.md §5): private upload, first page in the
// format preview, the server's checks as badges, and nothing ever blocks the request.

test.use({ viewport: { width: 1440, height: 900 } });
test.afterAll(removeE2eUploads);

const mm = (value: number) => (value * 72) / 25.4;

async function pdf(widthMm: number, heightMm: number, pages = 1) {
  const document = await PDFDocument.create();
  for (let index = 0; index < pages; index++) document.addPage([mm(widthMm), mm(heightMm)]);
  return Buffer.from(await document.save());
}

async function upload(page: Page, name: string, buffer: Buffer, mimeType = "application/pdf") {
  await page.getByTestId("artwork-input").setInputFiles({ name, mimeType, buffer });
  // Badges appear once the server has read the file.
  const file = page.getByTestId("artwork-file").filter({ hasText: name });
  await expect(file.locator("[data-level]").first()).toBeVisible();
  return file;
}

test("a print-ready PDF gets green badges and shows in the preview", async ({ page }) => {
  await page.goto("/produits/cartes-de-visite");
  await expect(
    page.getByText("Format du fichier : 89 × 59 mm, fonds perdus compris (2 mm de chaque côté)."),
  ).toBeVisible();

  const name = `e2e-carte-${Date.now()}.pdf`;
  const file = await upload(page, name, await pdf(89, 59, 2));
  await expect(file.getByText("Fichier PDF")).toBeVisible();
  await expect(file.getByText("Format 89 × 59 mm")).toBeVisible();
  await expect(page.getByRole("list", { name: "Pages" })).toContainText("2 pages");
  const box = page.getByRole("complementary", { name: "Votre demande" });
  // pdf.js drew the first page inside the trim box.
  await expect(box.locator("image")).toHaveCount(1);

  const [row] = await db.select().from(uploads).where(eq(uploads.originalName, name));
  expect(row).toMatchObject({ purpose: "artwork", status: "uploaded" });
  expect(row.checks).toMatchObject({ format: "pdf", contentMatches: true, pdf: { pages: 2 } });

  await box.getByRole("button", { name: "Demander un devis" }).click();
  const ready = page.getByRole("region", { name: "Votre demande est prête" });
  await expect(ready).toContainText(name);
});

test("a wrong file is flagged in orange or red, and the request still goes", async ({ page }) => {
  await page.goto("/produits/cartes-de-visite");
  const a4 = await upload(page, `e2e-a4-${Date.now()}.pdf`, await pdf(210, 297));
  await expect(a4.getByText("Format 210 × 297 mm au lieu de 89 × 59 mm")).toBeVisible();
  await expect(a4.locator('[data-level="warn"]')).toHaveCount(1);

  // A PNG renamed .pdf.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );
  const renamed = await upload(page, `e2e-faux-${Date.now()}.pdf`, png);
  await expect(renamed.getByText("Ce fichier n'est pas un vrai PDF")).toBeVisible();
  await expect(renamed.locator('[data-level="error"]')).toHaveCount(1);
  await expect(page.getByText(/ne bloquent pas votre demande/)).toBeVisible();

  await page
    .getByRole("complementary", { name: "Votre demande" })
    .getByRole("button", { name: "Demander un devis" })
    .click();
  await expect(page.getByRole("region", { name: "Votre demande est prête" })).toBeVisible();
});

test("the uploader goes away when the shop designs the file", async ({ page }) => {
  await page.goto("/produits/cartes-de-visite");
  await expect(page.getByRole("button", { name: "Choisir un fichier" })).toBeVisible();
  await page.getByRole("radio", { name: "Création graphique par notre équipe" }).check();
  await expect(page.getByRole("button", { name: "Choisir un fichier" })).toHaveCount(0);
});

test("the uploader is translated in Arabic", async ({ page }) => {
  await page.goto("/ar/produits/cartes-de-visite");
  await expect(page.getByRole("button", { name: "اختر ملفًا" })).toBeVisible();
  const file = await upload(page, `e2e-ar-${Date.now()}.pdf`, await pdf(89, 59, 2));
  await expect(file.getByText("ملف PDF")).toBeVisible();
});
