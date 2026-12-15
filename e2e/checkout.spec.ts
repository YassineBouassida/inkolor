import { expect, test, type Page } from "@playwright/test";
import { and, eq, gte, inArray } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { db } from "../db/index.ts";
import {
  auditLog,
  cartItems,
  orderItems,
  orders,
  productPrices,
  products,
  quoteLines,
  quoteRequests,
  settings,
  uploads,
} from "../db/schema.ts";
import { formatDinars } from "../lib/money.ts";
import { signedQuery } from "../lib/storage/signing.ts";
import { removeE2eOrders, removeE2eQuotes, removeE2eUploads } from "./cleanup.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Cart and checkout (docs/PLAN.md P3.3). Prices are business data: the roll-up's table is read
// first, the test's price is set and put back through the price editor (so the site's cache
// follows), and the table is restored from the database only if a step failed. The orders and
// the quote are the test's own ("E2E …"), deleted afterwards with their files and journal lines.

test.use({ viewport: { width: 1440, height: 1000 } });
const admin = testUser("admin", "E2E Admin commandes");
const staff = testUser("staff", "E2E Staff commandes");
const started = new Date(Date.now() - 1000);
const stamp = String(Date.now()).slice(-7);
let rollUpId = 0;
let before: (typeof productPrices.$inferSelect)[] = [];
let vat = 1900;

const ttcOf = (ht: number) => ht + Math.round((ht * vat) / 10000);
const cellLabel = "Prix HT, 1 ex. : 85 × 200 cm · Standard";

test.beforeAll(async () => {
  const [rollUp] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.slug, "roll-up"));
  rollUpId = rollUp.id;
  before = await db.select().from(productPrices).where(eq(productPrices.productId, rollUpId));
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, "vatRateBasisPoints"));
  if (typeof row?.value === "number") vat = row.value;
  await createUsers(admin, staff);
});

test.afterAll(async () => {
  const after = await db.select().from(productPrices).where(eq(productPrices.productId, rollUpId));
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
  // Lines a failed step left in a test cart.
  await db
    .delete(cartItems)
    .where(and(eq(cartItems.productId, rollUpId), gte(cartItems.createdAt, started)));
  await removeE2eOrders();
  await removeE2eQuotes();
  await removeE2eUploads();
  await db.delete(auditLog).where(inArray(auditLog.userId, [admin.id, staff.id]));
  await removeUsers(admin, staff);
});

/** Sets the roll-up's price for 1 piece through the editor ("" removes it). */
async function setPrice(page: Page, text: string) {
  await page.goto(`/admin/prix/${rollUpId}`);
  const cell = page.getByLabel(cellLabel, { exact: true });
  await cell.fill(text);
  const save = page.getByRole("button", { name: "Enregistrer les prix" });
  if (await save.isEnabled()) {
    await save.click();
    await expect(page.getByText("Aucune modification", { exact: true })).toBeVisible();
  }
}

async function fillContact(page: Page, name: string, email = "e2e-commande@example.com") {
  await page.getByLabel("Nom et prénom").fill(name);
  await page.getByLabel("Téléphone").fill(`22 ${stamp.slice(0, 3)} ${stamp.slice(3, 6)}`);
  await page.getByLabel("E-mail").fill(email);
}

test("a priced product goes through the cart to an order, its prices checked on the server", async ({
  browser,
}) => {
  const adminPage = await browser.newPage();
  await loginAs(adminPage, admin, "/admin/prix");
  const original = await (async () => {
    await adminPage.goto(`/admin/prix/${rollUpId}`);
    return adminPage.getByLabel(cellLabel, { exact: true }).inputValue();
  })();
  await setPrice(adminPage, "150");

  const visitor = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await visitor.newPage();
  await page.goto("/produits/roll-up");
  const box = page.getByRole("complementary", { name: "Votre demande" });
  await expect(box.getByText(formatDinars(ttcOf(150_000))).first()).toBeVisible({
    timeout: 15_000,
  });
  // No cart in the header until something is in it.
  await expect(page.getByRole("link", { name: /^Panier/ })).toHaveCount(0);
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 470]);
  await page.getByTestId("artwork-input").setInputFiles({
    name: "e2e-commande-rollup.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await expect(page.locator("[data-level]").first()).toBeVisible();
  await box.getByRole("button", { name: "Ajouter au panier" }).click();
  const added = page.getByRole("region", { name: "Ajouté au panier" });
  await expect(added.getByRole("heading")).toBeFocused();
  await expect(page.getByRole("link", { name: "Panier : 1 article" })).toBeVisible();

  // The cart: the line as the server prices it now, totals HT / VAT / TTC.
  await added.getByRole("link", { name: "Voir le panier" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Votre panier" })).toBeVisible();
  const line = page.getByRole("listitem", { name: "Roll-up" });
  await expect(line).toContainText("85 × 200 cm");
  await expect(line).toContainText("e2e-commande-rollup.pdf");
  await expect(line).toContainText(formatDinars(ttcOf(150_000)));
  await expect(page.getByTestId("order-total")).toHaveText(formatDinars(ttcOf(150_000)));
  await page.getByRole("link", { name: "Passer commande" }).click();

  // Checkout: an email is required, a delivery needs an address.
  await expect(page.getByRole("heading", { level: 1, name: "Passer commande" })).toBeVisible();
  await fillContact(page, "E2E Client commande", "");
  await page.getByRole("radio", { name: "Livraison" }).check();
  await page.getByRole("radio", { name: "Virement bancaire" }).check();
  const confirm = page.getByRole("button", { name: /^Confirmer la commande/ });
  await expect(confirm).toContainText(formatDinars(ttcOf(150_000)));
  await confirm.click();
  await expect(page.getByText("Cette adresse e-mail n'est pas valide.")).toBeVisible();
  await expect(page.getByText("Indiquez la ville.")).toBeVisible();
  await expect(page.getByText("Indiquez l'adresse de livraison.")).toBeVisible();
  await fillContact(page, "E2E Client commande");
  await page.getByLabel("Ville").fill("Sfax");
  await page.getByLabel("Adresse de livraison").fill("Route de Tunis, km 4");
  await page.getByLabel("Matricule fiscal (facultatif)").fill("1234567a/m/000");
  await page.getByTestId("payment-proof").setInputFiles({
    name: "e2e-preuve-virement.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await expect(page.getByText("e2e-preuve-virement.pdf · reçu")).toBeVisible();

  // Meanwhile the shop changes the price: the order is refused and the new total shown.
  await setPrice(adminPage, "160");
  await confirm.click();
  await expect(page.getByText(/Les prix ou le panier ont changé/)).toBeVisible();
  // (Next keeps the cart page in the DOM, hidden: the checkout's own summary.)
  const summary = page.getByRole("complementary", { name: "Votre commande" });
  await expect(summary.getByTestId("order-total")).toHaveText(formatDinars(ttcOf(160_000)));
  await expect(page.getByLabel("Ville")).toHaveValue("Sfax");
  await confirm.click();

  const placed = page.getByRole("region", { name: "Commande envoyée" });
  await expect(placed.getByRole("heading")).toBeFocused();
  const reference = (await placed.getByTestId("order-reference").textContent()) ?? "";
  expect(reference).toMatch(/^CMD-\d{4}-\d{4,}$/);
  await expect(placed).toContainText("e2e-commande@example.com");
  await expect(page.getByRole("link", { name: /^Panier/ })).toHaveCount(0);

  const [order] = await db.select().from(orders).where(eq(orders.reference, reference));
  expect(order).toMatchObject({
    name: "E2E Client commande",
    email: "e2e-commande@example.com",
    taxId: "1234567A/M/000",
    fulfilment: "delivery",
    city: "Sfax",
    paymentMethod: "transfer",
    paymentStatus: "proof_received",
    status: "new",
    totalHtMillimes: 160_000,
    totalTtcMillimes: ttcOf(160_000),
    vatBasisPoints: vat,
    quoteRequestId: null,
  });
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ designation: "Roll-up", quantity: 1, totalHtMillimes: 160_000 });
  expect(items[0].summary.fr.map((row) => row.value)).toContain("85 × 200 cm");
  expect(items[0].config).toMatchObject({ product: "roll-up", schema: { slug: "roll-up" } });
  const files = await db.select().from(uploads).where(eq(uploads.orderId, order.id));
  expect(files.map((file) => [file.originalName, file.purpose]).sort()).toEqual([
    ["e2e-commande-rollup.pdf", "artwork"],
    ["e2e-preuve-virement.pdf", "payment_proof"],
  ]);
  expect(
    await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.productId, rollUpId), gte(cartItems.createdAt, started))),
  ).toEqual([]);

  // The shop sees it in the back office, files and proof included.
  const staffPage = await browser.newPage();
  await loginAs(staffPage, staff, "/admin/commandes");
  await staffPage.getByRole("link", { name: new RegExp(reference) }).click();
  await expect(staffPage.getByRole("heading", { level: 1, name: reference })).toBeVisible();
  await expect(staffPage.getByText("Route de Tunis, km 4")).toBeVisible();
  // (The board, kept in the DOM, shows it too: the order's own payment card.)
  await expect(
    staffPage
      .getByRole("region", { name: "Paiement", exact: true })
      .getByText("Virement · preuve reçue", { exact: true }),
  ).toBeVisible();
  await expect(staffPage.getByRole("link", { name: /e2e-preuve-virement\.pdf/ })).toBeVisible();
  await expect(staffPage.getByText("e2e-commande-rollup.pdf")).toBeVisible();

  // The price back as it was, through the editor.
  await setPrice(adminPage, original);
  await visitor.close();
});

test("an accepted quote becomes an order, once", async ({ page }) => {
  const [{ id }] = await db
    .insert(quoteRequests)
    .values({
      reference: `IO-E2E-${stamp}`,
      source: "custom",
      name: "E2E Client devis commande",
      phone: `+2162${stamp}`,
      email: "e2e-devis-commande@example.com",
      company: "E2E Société",
      message: "Des cartes pour un salon.",
      config: { product: "projet-sur-mesure" },
      status: "accepted",
      locale: "fr",
    })
    .$returningId();
  await db.insert(quoteLines).values([
    {
      quoteRequestId: id,
      position: 0,
      designation: "Cartes 85 × 55",
      quantity: 500,
      unitPriceMillimes: 90,
    },
    {
      quoteRequestId: id,
      position: 1,
      designation: "Livraison salon",
      quantity: 1,
      unitPriceMillimes: 15_000,
    },
  ]);
  const link = `?${signedQuery("quote", String(id), 3600)}`;
  const ht = 500 * 90 + 15_000;
  const ttc = ht + Math.round((ht * vat) / 10000);

  await page.goto(`/devis/${id}${link}`);
  await page.getByRole("link", { name: "Passer commande" }).click();
  await expect(page.getByText(`D'après le devis accepté IO-E2E-${stamp}.`)).toBeVisible();
  await expect(page.getByLabel("Nom et prénom")).toHaveValue("E2E Client devis commande");
  await expect(page.getByLabel("E-mail")).toHaveValue("e2e-devis-commande@example.com");
  await expect(page.getByText("Prix HT par ligne, comme sur le devis.")).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Votre commande" }).getByTestId("order-total"),
  ).toHaveText(formatDinars(ttc));
  // Pickup and cash are the defaults.
  await page.getByRole("button", { name: /^Confirmer la commande/ }).click();
  const placed = page.getByRole("region", { name: "Commande envoyée" });
  const reference = (await placed.getByTestId("order-reference").textContent()) ?? "";

  const [order] = await db.select().from(orders).where(eq(orders.reference, reference));
  expect(order).toMatchObject({
    quoteRequestId: id,
    company: "E2E Société",
    fulfilment: "pickup",
    paymentMethod: "cash",
    paymentStatus: "pending",
    totalHtMillimes: ht,
    totalTtcMillimes: ttc,
  });
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  expect(items.map((item) => [item.designation, item.totalHtMillimes])).toEqual([
    ["Cartes 85 × 55", 45_000],
    ["Livraison salon", 15_000],
  ]);

  // Once: the quote page shows the order, and its checkout is closed.
  await page.goto(`/devis/${id}${link}`);
  await expect(page.getByText(`commande ${reference} passée`)).toBeVisible();
  await expect(page.getByRole("link", { name: "Passer commande" })).toHaveCount(0);
  await page.goto(`/commande?devis=${id}&${signedQuery("quote", String(id), 3600)}`);
  await expect(
    page.getByRole("heading", { name: "Ce devis ne peut pas être commandé ici" }),
  ).toBeVisible();
  // A forged link opens nothing.
  await page.goto(`/commande?devis=${id}&expires=9999999999&signature=${"x".repeat(43)}`);
  await expect(
    page.getByRole("heading", { name: "Ce devis ne peut pas être commandé ici" }),
  ).toBeVisible();
});

test("an empty cart can't be ordered, and the cart page says so", async ({ page }) => {
  await page.goto("/panier");
  await expect(page.getByText("Votre panier est vide.")).toBeVisible();
  await page.goto("/commande");
  await expect(page.getByRole("heading", { name: "Votre panier est vide" })).toBeVisible();
});
