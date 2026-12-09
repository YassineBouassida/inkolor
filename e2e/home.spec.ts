import { expect, test } from "@playwright/test";

test("home page renders in French by default, left to right", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("INK'OLORS");
});

test("/ar renders in Arabic, right to left", async ({ page }) => {
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("مطبعة احترافية في صفاقس", { exact: true })).toBeVisible();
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
