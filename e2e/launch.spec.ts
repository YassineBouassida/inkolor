import { expect, test } from "@playwright/test";
import { db } from "../db/index.ts";
import { portfolioItems } from "../db/schema.ts";

// Launch checks (docs/PLAN.md P1.13): crawlers, sharing, legal pages, no broken link or image,
// and no unapproved photo reachable by its address.

test("robots.txt keeps crawlers out of the private pages", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  for (const path of [
    "/admin",
    "/ar/admin",
    "/api/",
    "/connexion",
    "/devis/",
    "/panier",
    "/commande",
  ]) {
    expect(robots).toContain(`Disallow: ${path}`);
  }
  expect(robots).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);
});

test("the sitemap lists every public page in both languages", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/produits/cartes-de-visite", "/sur-mesure", "/mentions-legales"]) {
    expect(sitemap).toContain(`${path}</loc>`);
    expect(sitemap).toContain(`/ar${path}</loc>`);
  }
  expect(sitemap).toContain('hreflang="ar"');
  expect(sitemap).not.toContain("/admin");
});

test("shared links get a title, a description and the brand picture", async ({ page, request }) => {
  await page.goto("/");
  const meta = (selector: string) => page.locator(selector).getAttribute("content");
  expect(await meta('meta[property="og:site_name"]')).toBe("INK'OLORS");
  expect(await meta('meta[property="og:locale"]')).toBe("fr_TN");
  const image = await meta('meta[property="og:image"]');
  expect(image).toBeTruthy();
  const picture = await request.get(new URL(image ?? "").pathname);
  expect(picture.headers()["content-type"]).toBe("image/png");
  expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
});

for (const [path, title, detail] of [
  ["/mentions-legales", "Mentions légales", "Sfax"],
  ["/confidentialite", "Confidentialité", "2004-63"],
  ["/ar/mentions-legales", "البيانات القانونية", "صفاقس"],
  ["/ar/confidentialite", "سياسة الخصوصية", "عدد 63 لسنة 2004"],
]) {
  test(`${path} is there`, async ({ page }) => {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator("main")).toContainText(detail);
  });
}

for (const start of ["/", "/ar", "/produits", "/sur-mesure"]) {
  test(`every link and image on ${start} works`, async ({ page, request }) => {
    await page.goto(start);
    // Lazy images load once scrolled to.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    });
    const links = await page
      .locator("a[href^='/']")
      .evaluateAll((anchors) =>
        anchors.map((anchor) => (anchor as HTMLAnchorElement).getAttribute("href") ?? ""),
      );
    const paths = [...new Set(links.map((href) => href.split("#")[0] || "/"))];
    for (const path of paths) {
      const response = await request.get(path, { maxRedirects: 5 });
      expect(response.status(), path).toBeLessThan(400);
    }
    const broken = await page.locator("img").evaluateAll((images) =>
      images
        .map((image) => image as HTMLImageElement)
        .filter((image) => image.complete && image.naturalWidth === 0)
        .map((image) => image.currentSrc || image.src),
    );
    expect(broken).toEqual([]);
  });
}

test("unapproved photos and the old public folder can't be opened by visitors", async ({
  request,
}) => {
  const rows = await db.select().from(portfolioItems);
  for (const row of rows) {
    const status = (await request.get(row.file)).status();
    expect(status, row.file).toBe(row.clientApproved && !row.archived ? 200 : 404);
    // The photos used to be in public/portfolio: that address is gone.
    const name = row.file.split("/").pop();
    expect((await request.get(`/portfolio/${name}`)).status()).toBe(404);
  }
});
