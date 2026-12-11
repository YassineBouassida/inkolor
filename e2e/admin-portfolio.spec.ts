import { expect, test } from "@playwright/test";
import { desc, inArray } from "drizzle-orm";
import sharp from "sharp";
import { db } from "../db/index.ts";
import { auditLog, portfolioItems } from "../db/schema.ts";
import { removeE2ePortfolio } from "./cleanup.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Réalisations (docs/BACK-OFFICE.md): a photo uploaded by the team stays private until the client
// agrees; then it's on the site. The test photo is removed afterwards.

const staff = testUser("staff", "Équipe Réalisations E2E");

test.beforeAll(async () => {
  await createUsers(staff);
});

test.afterAll(async () => {
  await removeE2ePortfolio();
  await db.delete(auditLog).where(inArray(auditLog.userId, [staff.id]));
  await removeUsers(staff);
});

test.use({ viewport: { width: 1440, height: 900 } });

test("upload, describe, approve: the photo goes public", async ({ page, browser }) => {
  const photo = await sharp({
    create: { width: 1200, height: 900, channels: 3, background: { r: 108, g: 24, b: 120 } },
  })
    .png()
    .toBuffer();

  await loginAs(page, staff, "/admin/realisations");
  // The file input only reacts once React has hydrated the page.
  await page.waitForLoadState("networkidle");
  await page.getByTestId("portfolio-input").setInputFiles({
    name: "E2E photo.png",
    mimeType: "image/png",
    buffer: photo,
  });
  const card = page.getByRole("listitem", { name: "E2E photo" });
  await expect(card).toContainText("Non approuvée");
  const [item] = await db.select().from(portfolioItems).orderBy(desc(portfolioItems.id)).limit(1);
  expect(item).toMatchObject({ width: 1200, height: 900, clientApproved: false });
  expect(item.file).toMatch(/^\/media\/portfolio\/[0-9a-f-]{36}\.jpg$/);

  // Not public yet: a visitor gets nothing, the team sees it.
  const visitor = await browser.newContext();
  expect((await visitor.request.get(item.file)).status()).toBe(404);
  expect((await page.request.get(item.file)).status()).toBe(200);

  await card.getByRole("link", { name: "Modifier" }).click();
  await page.getByLabel("Titre (français)").fill("E2E Photo d'atelier");
  await page.getByLabel("Description de la photo (français)").fill("Une feuille violette");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré.")).toBeVisible();
  await page.getByRole("switch", { name: "Le client a donné son accord pour la montrer" }).click();
  await expect(
    page.getByRole("switch", { name: "Le client a donné son accord pour la montrer" }),
  ).toBeChecked();

  // Public now: on /realisations, and the file loads for anyone.
  await expect.poll(async () => (await visitor.request.get(item.file)).status()).toBe(200);
  const site = await visitor.newPage();
  await site.goto("/realisations");
  await expect(site.getByText("E2E Photo d'atelier").first()).toBeVisible();
  await visitor.close();
});

test("the order can be changed", async ({ page }) => {
  await loginAs(page, staff, "/admin/realisations");
  // The photo grid (the menu has list items too).
  const cards = page.getByRole("main").getByRole("list").first().getByRole("listitem");
  const first = await cards.first().getAttribute("aria-label");
  const second = await cards.nth(1).getAttribute("aria-label");
  await page.getByRole("button", { name: `Descendre ${first}` }).click();
  await expect(cards.first()).toHaveAttribute("aria-label", second ?? "");
  await page.getByRole("button", { name: `Monter ${first}` }).click();
  await expect(cards.first()).toHaveAttribute("aria-label", first ?? "");
});
