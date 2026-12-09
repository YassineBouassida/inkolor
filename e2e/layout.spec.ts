import { expect, test } from "@playwright/test";

// Site chrome on public pages: top bar, header with mega menu, footer, mobile action bar.

test("top bar and footer show the shop's details from the database", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Tél. 22 500 930" })).toHaveAttribute(
    "href",
    "tel:+21622500930",
  );
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/21622500930",
  );
  await expect(footer).toContainText("Sfax 3081, Tunisie");
  // Unknown facts stay visible placeholders (docs/PLAN.md open question 2).
  await expect(footer).toContainText("[Horaires à confirmer]");

  await page.goto("/ar");
  await expect(page.getByRole("contentinfo")).toContainText("صفاقس 3081، تونس");
});

test("the mega menu lists the products by category", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  const trigger = nav.getByRole("button", { name: "Produits" });
  await trigger.click();
  await expect(nav.getByText("Papeterie & cartes")).toBeVisible();
  await expect(nav.getByRole("link", { name: "Cartes de visite" })).toHaveAttribute(
    "href",
    "/produits/cartes-de-visite",
  );
  await trigger.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  await page.goto("/ar");
  const navAr = page.getByRole("navigation", { name: "التنقل الرئيسي" });
  await navAr.getByRole("button", { name: "المنتجات" }).click();
  await expect(navAr.getByRole("link", { name: "بطاقات الزيارة" })).toHaveAttribute(
    "href",
    "/ar/produits/cartes-de-visite",
  );
});

test("the mega menu works with the keyboard alone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  const trigger = nav.getByRole("button", { name: "Produits" });
  // Keyboard users reach it with Tab; focus() stands in for the tabs before it.
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(nav.getByRole("link", { name: "Cartes de visite" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
});

test("on a phone: menu sheet and the Appeler / WhatsApp / Devis bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const bar = page.getByRole("navigation", { name: "Contact rapide" });
  await expect(bar.getByRole("link", { name: "Appeler" })).toHaveAttribute(
    "href",
    "tel:+21622500930",
  );
  await expect(bar.getByRole("link", { name: "Devis" })).toBeVisible();

  await page.getByRole("button", { name: "Menu" }).click();
  const sheet = page.getByRole("dialog", { name: "Menu" });
  await expect(sheet).toBeVisible();
  await sheet.getByText("Produits", { exact: true }).click();
  await expect(sheet.getByRole("link", { name: "Flyers" })).toBeVisible();
  await sheet.getByRole("button", { name: "Fermer le menu" }).click();
  await expect(sheet).toBeHidden();
});

test("on a desktop the action bar is hidden", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Contact rapide" })).toBeHidden();
});

test("the skip link jumps to the content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Aller au contenu" });
  await expect(skip).toBeFocused();
  await skip.press("Enter");
  await expect(page).toHaveURL(/#contenu$/);
});
