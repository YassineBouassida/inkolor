import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/index.ts";
import { auditLog, productPrices, products, settings } from "../db/schema.ts";
import { formatDinars } from "../lib/money.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Prix in the back office (docs/PLAN.md P3.2). Prices are business data: the roll-up's table is
// read first and put back after. The one price the test sets goes through the editor and is put
// back through the editor too, so the site's "prices" cache follows; the CSV import is checked
// without saving.

test.use({ viewport: { width: 1440, height: 1000 } });
const admin = testUser("admin", "E2E Admin prix");
const staff = testUser("staff", "E2E Staff prix");
let rollUpId = 0;
let before: (typeof productPrices.$inferSelect)[] = [];

const tableOf = (id: number) =>
  db.select().from(productPrices).where(eq(productPrices.productId, id));

test.beforeAll(async () => {
  const [rollUp] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.slug, "roll-up"));
  rollUpId = rollUp.id;
  before = await tableOf(rollUpId);
  await createUsers(admin, staff);
});
test.afterAll(async () => {
  // Only if a step failed half-way: the table back exactly as it was.
  const after = await tableOf(rollUpId);
  const same = (row: (typeof before)[number]) =>
    after.some(
      (other) =>
        other.kind === row.kind &&
        other.combo === row.combo &&
        other.quantity === row.quantity &&
        other.unit === row.unit &&
        other.amount === row.amount,
    );
  if (after.length !== before.length || !before.every(same)) {
    await db.delete(productPrices).where(eq(productPrices.productId, rollUpId));
    if (before.length > 0) await db.insert(productPrices).values(before);
  }
  await db.delete(auditLog).where(inArray(auditLog.userId, [admin.id, staff.id]));
  await removeUsers(admin, staff);
});

test("staff can't open Prix", async ({ page }) => {
  await loginAs(page, staff);
  await expect(page.getByRole("link", { name: "Prix" })).toHaveCount(0);
  await page.goto("/admin/prix");
  await expect(page.getByRole("heading", { name: "Prix" })).toHaveCount(0);
});

test("a price set in the table shows on the product page, then is put back", async ({
  page,
  context,
}) => {
  await loginAs(page, admin, "/admin/prix");
  await expect(page.getByRole("heading", { name: "Prix", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Roll-up", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Prix : Roll-up" })).toBeVisible();

  // The form's default choice (85 × 200 cm, Standard) for 1 roll-up.
  const cell = page.getByLabel("Prix HT, 1 ex. : 85 × 200 cm · Standard", { exact: true });
  const original = await cell.inputValue();
  const [{ value: vat }] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, "vatRateBasisPoints"));
  const ht = 150_000;
  const ttc = ht + Math.round((ht * Number(vat ?? 1900)) / 10000);

  await cell.fill("abc");
  await page.getByRole("button", { name: "Enregistrer les prix" }).click();
  await expect(page.getByText(/Des cases ne sont pas lisibles/)).toBeVisible();
  await cell.fill("150");
  await expect(page.getByText("1 modification", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer les prix" }).click();
  await expect(page.getByText("Aucune modification", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Prix enregistrés/)).toBeVisible();
  const [row] = await db
    .select()
    .from(productPrices)
    .where(
      and(
        eq(productPrices.productId, rollUpId),
        eq(productPrices.combo, "format=85x200;quality=standard"),
        eq(productPrices.quantity, 1),
      ),
    );
  expect(row).toMatchObject({ kind: "grid", unit: "tier", amount: ht, updatedBy: admin.id });

  // The customer sees it right away.
  const site = await context.newPage();
  await site.goto("/produits/roll-up");
  await expect(site.getByText(formatDinars(ttc)).first()).toBeVisible({ timeout: 15_000 });

  // Put back as it was.
  await cell.fill(original);
  await page.getByRole("button", { name: "Enregistrer les prix" }).click();
  await expect(page.getByText("Aucune modification", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Prix enregistrés/)).toBeVisible();
  if (original === "") {
    await site.reload();
    await expect(site.getByText("Sur devis").first()).toBeVisible({ timeout: 15_000 });
    await expect(site.getByText(formatDinars(ttc))).toHaveCount(0);
  }
  expect((await tableOf(rollUpId)).length).toBe(before.length);
});

test("the CSV goes out and comes back in for checking, nothing saved", async ({ page }) => {
  await loginAs(page, admin, `/admin/prix/${rollUpId}`);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter (CSV)" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("prix-roll-up.csv");
  const text = await readFile(await file.path(), "utf8");
  expect(text.split("\r\n")[0]).toBe("﻿format;quality;1;2;5;10;20;50;100");
  expect(text.split("\r\n")).toHaveLength(1 + 6 + 1);

  const input = page.getByTestId("price-csv");
  // (Next's route announcer is an alert too.)
  const errors = page.getByRole("alert").filter({ hasText: "Ligne" });
  await input.setInputFiles({
    name: "prix.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("format;quality;1\nrouge;premium;12\n100x200;premium;abc\n"),
  });
  await expect(errors).toContainText("Ligne 2 : combinaison inconnue");
  await expect(errors).toContainText("Ligne 3 : un prix n'est pas lisible");

  const premium = page.getByLabel("Prix HT, 1 ex. : 100 × 200 cm · Premium (embase large)", {
    exact: true,
  });
  const original = await premium.inputValue();
  await input.setInputFiles({
    name: "prix.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("format;quality;1\n100x200;premium;99,5\n"),
  });
  await expect(page.getByText(/^1 case lue/)).toBeVisible();
  await expect(premium).toHaveValue("99,500");
  await expect(errors).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler les modifications" }).click();
  await expect(premium).toHaveValue(original);
  await expect(page.getByText("Aucune modification", { exact: true })).toBeVisible();
  expect((await tableOf(rollUpId)).length).toBe(before.length);
});
