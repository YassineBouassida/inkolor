import { expect, test } from "@playwright/test";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// The back office's guide (/guide-224456688): open to whoever has its link, and found nowhere
// else. No login; never linked from the site, never indexed, its address never sent on.

test.use({ viewport: { width: 1440, height: 1000 } });
const guide = "/guide-224456688";
const staff = testUser("staff", "E2E Staff guide");

test.beforeAll(() => createUsers(staff));
test.afterAll(() => removeUsers(staff));

test("the link opens the guide, with its pictures and videos, without logging in", async ({
  page,
}) => {
  const response = await page.goto(guide);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Guide du back office" })).toBeVisible();
  for (const title of [
    "Les vidéos",
    "Se connecter",
    "Commandes et BAT",
    "À remplir avant le lancement",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
  }
  await expect(page.getByText("Recevoir le lien", { exact: true })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");

  const picture = page.getByRole("img", { name: /La page de connexion/ });
  await picture.scrollIntoViewIfNeeded();
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(1280);
  await expect(page.locator("video")).toHaveCount(3);

  // Videos in ranges (scrubbing), never indexed, and only names from the guide's folder.
  const range = await page.request.get(`/api${guide}/guide-1-devis.webm`, {
    headers: { Range: "bytes=0-1023" },
  });
  expect(range.status()).toBe(206);
  expect(range.headers()["content-range"]).toMatch(/^bytes 0-1023\/\d+$/);
  expect(range.headers()["x-robots-tag"]).toContain("noindex");
  expect((await range.body()).length).toBe(1024);
  expect((await page.request.get(`/api${guide}/..%2F..%2F.env.local`)).status()).toBe(404);
  expect((await page.request.get(`/api${guide}/absent.png`)).status()).toBe(404);
});

test("nothing on the site leads to it", async ({ page, request }) => {
  for (const path of ["/robots.txt", "/sitemap.xml"]) {
    expect(await (await request.get(path)).text()).not.toContain("guide-224456688");
  }
  // Not the public pages, not the back office.
  await page.goto("/");
  await expect(page.locator('a[href*="guide-224456688"]')).toHaveCount(0);
  await loginAs(page, staff, "/admin");
  await expect(page.locator('a[href*="guide-224456688"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Guide" })).toHaveCount(0);
  // The old address and generic ones lead nowhere (the old one, even signed in).
  expect((await page.goto("/admin/guide"))?.status()).toBe(404);
  expect((await request.get("/guide")).status()).toBe(404);
  expect((await request.get("/api/admin/guide/01-connexion.png")).status()).toBe(404);
});
