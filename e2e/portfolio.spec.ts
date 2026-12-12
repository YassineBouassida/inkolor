import { expect, test } from "@playwright/test";
import { portfolioVisibility } from "./portfolio-data.ts";

// /realisations: every public job, never unapproved client work (docs/BRAND.md, Photos).

test("the portfolio page shows approved client work only", async ({ page }) => {
  const response = await page.goto("/realisations");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Nos réalisations | INK'OLORS");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nos réalisations");

  // The approvals as they are in the back office now.
  const { shown, hidden } = await portfolioVisibility();
  for (const title of shown) {
    await expect(page.getByRole("button", { name: `Agrandir : ${title}` })).toBeVisible();
  }
  for (const alt of hidden) {
    await expect(page.getByRole("img", { name: alt, exact: true })).toHaveCount(0);
  }
  // The workshop photo is approved but isn't client work: it stays on the home page.
  await expect(page.getByRole("img", { name: /table numérique/ })).toHaveCount(0);
});

test("a job opens full size with its caption", async ({ page }) => {
  await page.goto("/realisations");
  await page.getByRole("button", { name: "Agrandir : Stickers ronds avec dorure" }).click();
  const dialog = page.getByRole("dialog", { name: "Stickers ronds avec dorure" });
  await expect(dialog).toContainText("Étiquettes rondes transparentes avec dorure à chaud");
  await dialog.getByRole("button", { name: "Fermer" }).click();
  await expect(dialog).toBeHidden();
});

test("the Arabic portfolio is right to left", async ({ page }) => {
  await page.goto("/ar/realisations");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("أعمالنا");
  await expect(page.getByText("ملصقات دائرية مذهبة")).toBeVisible();
});
