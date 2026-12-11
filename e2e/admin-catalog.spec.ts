import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { db } from "../db/index.ts";
import { auditLog, products, quoteRequests } from "../db/schema.ts";
import { removeE2eQuotes } from "./cleanup.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Produits, Clients and Journal (docs/BACK-OFFICE.md). The product touched here is put back
// exactly as it was (definition, version, visibility), so the seed keeps owning it.

const admin = testUser("admin", "Admin Catalogue E2E");
const slug = "chemises-a-rabats";
let original: typeof products.$inferSelect;
const phone = `+2169${String(Date.now()).slice(-7)}`;

test.beforeAll(async () => {
  await createUsers(admin);
  [original] = await db.select().from(products).where(eq(products.slug, slug));
  await db.insert(quoteRequests).values([
    {
      reference: `IO-E2E-C1${phone.slice(-5)}`,
      source: "contact",
      name: "E2E Client Fidèle",
      phone,
      locale: "fr",
      message: "Premier",
    },
    {
      reference: `IO-E2E-C2${phone.slice(-5)}`,
      source: "contact",
      name: "E2E Client Fidèle",
      company: "E2E SARL",
      phone,
      email: "e2e-fidele@example.com",
      locale: "fr",
      message: "Second",
    },
  ]);
});

test.afterAll(async () => {
  const { schema, version, schemaEditedAt, enabled } = original;
  await db
    .update(products)
    .set({ schema, version, schemaEditedAt, enabled })
    .where(eq(products.id, original.id));
  await db.delete(auditLog).where(inArray(auditLog.userId, [admin.id]));
  await removeE2eQuotes();
  await removeUsers(admin);
});

test.use({ viewport: { width: 1440, height: 900 } });

test("a product is hidden from the site, and its texts edited", async ({ page }) => {
  await loginAs(page, admin, "/admin/produits");
  await page.getByRole("switch", { name: "Masquer Chemises à rabats du site" }).click();
  await expect(
    page.getByRole("switch", { name: "Afficher Chemises à rabats sur le site" }),
  ).toBeVisible();
  const [hidden] = await db.select().from(products).where(eq(products.slug, slug));
  expect(hidden.enabled).toBe(false);
  // The menu no longer offers it (cached data refreshed on save).
  await page.goto("/produits");
  await expect(page.getByRole("link", { name: /Chemises à rabats/ })).toHaveCount(0);

  await page.goto(`/admin/produits/${original.id}`);
  await page.getByRole("switch", { name: /Chemises à rabats/ }).click();
  await page.getByLabel("Nom (français)").fill("Chemises à rabats E2E");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré.")).toBeVisible();
  const [edited] = await db.select().from(products).where(eq(products.slug, slug));
  expect(edited).toMatchObject({ enabled: true, version: original.version + 1 });
  expect(edited.schema.name.fr).toBe("Chemises à rabats E2E");
  expect(edited.schemaEditedAt).not.toBeNull();
  await page.goto(`/produits/${slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chemises à rabats E2E");
});

test("customers come from the requests, one per phone, with a CSV export", async ({ page }) => {
  await loginAs(page, admin, `/admin/clients?q=${phone.slice(-7)}`);
  await expect(page.getByText("1 client", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: /E2E Client Fidèle/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E Client Fidèle" })).toBeVisible();
  await expect(page.getByText("E2E SARL", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: `IO-E2E-C1${phone.slice(-5)}` }).first(),
  ).toBeAttached();

  const csv = await page.request.get("/api/admin/clients");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-disposition"]).toContain("clients-inkolors-");
  expect(await csv.text()).toContain("E2E Client Fidèle;E2E SARL;");
});

test("the journal lists who did what", async ({ page }) => {
  await loginAs(page, admin, "/admin/journal?type=product");
  await expect(page.getByText("Produit masqué du site").first()).toBeVisible();
  await expect(page.getByText(admin.name).first()).toBeVisible();
});

test("visitors can't download the customers", async ({ request }) => {
  expect((await request.get("/api/admin/clients")).status()).toBe(403);
});
