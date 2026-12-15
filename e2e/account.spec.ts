import { expect, test, type Page } from "@playwright/test";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { db } from "../db/index.ts";
import { readSeed } from "../db/seed-data.ts";
import {
  auditLog,
  cartItems,
  orderItems,
  orderProofs,
  orders,
  productPrices,
  products,
  settings,
  uploads,
  users,
} from "../db/schema.ts";
import { catalogSchema, productSchema } from "../lib/forms/definition.ts";
import { defaultValues } from "../lib/forms/engine.ts";
import { formatDinars } from "../lib/money.ts";
import { signedQuery } from "../lib/storage/signing.ts";
import { removeE2eOrders, removeE2eUploads } from "./cleanup.ts";
import { createUsers, loginAs, removeUsers, testUser, type TestUser } from "./login.ts";

// The customer account (docs/PLAN.md P3.4). The order is the test's own ("E2E …"), made in the
// database; its customer's account is made by their first login link, as on the real site, and
// deleted afterwards. The roll-up's price (for "Commander à nouveau") is set and put back through
// the price editor, and restored from the database only if a step failed.

test.use({ viewport: { width: 1440, height: 1000 } });
const stamp = String(Date.now()).slice(-7);
const email = `e2e-compte-${stamp}@example.com`;
// Made by the login link itself (loginAs only needs the email); the id is read afterwards.
const customer: TestUser = { id: "", email, name: "E2E Client compte", role: "staff" };
const staff = testUser("staff", "E2E Staff compte");
const admin = testUser("admin", "E2E Admin compte");
const started = new Date(Date.now() - 1000);
let orderId = 0;
let reference = "";
let rollUpId = 0;
let pricesBefore: (typeof productPrices.$inferSelect)[] = [];

const pdf = async () => {
  const document = await PDFDocument.create();
  document.addPage([200, 470]);
  return Buffer.from(await document.save());
};

test.beforeAll(async () => {
  await createUsers(staff, admin);
  const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
    "products.json",
  );
  const product = productSchema.parse(
    seed.products.find((raw) => (raw as { slug: string }).slug === "roll-up"),
  );
  const [row] = await db
    .select({ id: products.id, version: products.version })
    .from(products)
    .where(eq(products.slug, "roll-up"));
  rollUpId = row.id;
  pricesBefore = await db.select().from(productPrices).where(eq(productPrices.productId, rollUpId));
  reference = `CMD-E2E-${stamp}`;
  const [{ id }] = await db
    .insert(orders)
    .values({
      reference,
      name: "E2E Client compte",
      phone: `+2162${stamp}`,
      email,
      fulfilment: "pickup",
      paymentMethod: "transfer",
      totalHtMillimes: 150_000,
      vatMillimes: 28_500,
      totalTtcMillimes: 178_500,
      vatBasisPoints: 1900,
      locale: "fr",
    })
    .$returningId();
  orderId = id;
  await db.insert(orderItems).values({
    orderId,
    productId: rollUpId,
    productVersion: row.version,
    config: {
      product: "roll-up",
      name: product.name,
      values: defaultValues(product, catalogSchema.parse(seed)),
    },
    designation: "Roll-up",
    summary: { fr: [{ label: "Format", value: "85 × 200 cm" }], ar: [] },
    quantity: 1,
    totalHtMillimes: 150_000,
  });
});

test.afterAll(async () => {
  const after = await db.select().from(productPrices).where(eq(productPrices.productId, rollUpId));
  const same = (row: (typeof pricesBefore)[number]) =>
    after.some(
      (other) =>
        other.kind === row.kind &&
        other.combo === row.combo &&
        other.quantity === row.quantity &&
        other.unit === row.unit &&
        other.amount === row.amount,
    );
  if (after.length !== pricesBefore.length || !pricesBefore.every(same)) {
    await db.delete(productPrices).where(eq(productPrices.productId, rollUpId));
    if (pricesBefore.length > 0) await db.insert(productPrices).values(pricesBefore);
  }
  await db
    .delete(cartItems)
    .where(and(eq(cartItems.productId, rollUpId), gte(cartItems.createdAt, started)));
  await removeE2eOrders();
  await removeE2eUploads();
  const [account] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  await db.delete(auditLog).where(inArray(auditLog.userId, [staff.id, admin.id]));
  await removeUsers(staff, admin, ...(account ? [{ ...customer, id: account.id }] : []));
});

async function sendBat(page: Page, note: string) {
  await page.goto(`/admin/commandes/${orderId}`);
  await page.getByLabel("Fichier du BAT (PDF ou image)").setInputFiles({
    name: `e2e-bat-${Date.now()}.pdf`,
    mimeType: "application/pdf",
    buffer: await pdf(),
  });
  await page.getByLabel("Mot pour le client (facultatif)").fill(note);
  await page.getByRole("button", { name: "Envoyer le BAT au client" }).click();
  await expect(page.getByText(/^BAT envoyé : le client le reçoit/)).toBeVisible();
}

test("a customer's first login link makes their account, with their order in it", async ({
  page,
}) => {
  // No account yet: the link request makes one, from the order's name and phone.
  await loginAs(page, customer, "/compte");
  const [account] = await db.select().from(users).where(eq(users.email, email));
  expect(account).toMatchObject({ role: "customer", name: "E2E Client compte", active: true });
  await expect(page.getByRole("heading", { level: 1, name: "Mon compte" })).toBeVisible();
  await expect(page.getByText(`Connecté avec ${email}.`)).toBeVisible();
  const row = page.getByRole("link", { name: new RegExp(reference) });
  await expect(row).toContainText("Reçue");
  await expect(
    page.getByText("Pas encore de demande de devis avec cette adresse e-mail."),
  ).toBeVisible();
  // A customer has no back office.
  await expect(page.getByRole("link", { name: "Ouvrir le back office" })).toHaveCount(0);

  // Files: one sent, then replaced; the first stays, marked replaced.
  await row.click();
  await expect(
    page.getByRole("heading", { level: 1, name: `Commande ${reference}` }),
  ).toBeVisible();
  await expect(page.getByText(/L'atelier vérifie vos fichiers et prépare le BAT/)).toBeVisible();
  await page.getByTestId("add-file").setInputFiles({
    name: "e2e-compte-v1.pdf",
    mimeType: "application/pdf",
    buffer: await pdf(),
  });
  await expect(page.getByText("e2e-compte-v1.pdf")).toBeVisible();
  const [first] = await db
    .select()
    .from(uploads)
    .where(and(eq(uploads.orderId, orderId), eq(uploads.originalName, "e2e-compte-v1.pdf")));
  await page.getByTestId(`replace-${first.id}`).setInputFiles({
    name: "e2e-compte-v2.pdf",
    mimeType: "application/pdf",
    buffer: await pdf(),
  });
  await expect(page.getByText("e2e-compte-v2.pdf")).toBeVisible();
  await expect(page.getByText("remplacé", { exact: true })).toBeVisible();
  const files = await db
    .select({ name: uploads.originalName, replacedAt: uploads.replacedAt })
    .from(uploads)
    .where(and(eq(uploads.orderId, orderId), eq(uploads.purpose, "artwork")))
    .orderBy(asc(uploads.createdAt));
  expect(files.map((file) => [file.name, file.replacedAt !== null])).toEqual([
    ["e2e-compte-v1.pdf", true],
    ["e2e-compte-v2.pdf", false],
  ]);

  // The bank transfer's proof, sent later.
  await page.getByTestId("add-payment-proof").setInputFiles({
    name: "e2e-compte-preuve.pdf",
    mimeType: "application/pdf",
    buffer: await pdf(),
  });
  await expect(page.getByText("Virement bancaire · preuve reçue")).toBeVisible();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  expect(order.paymentStatus).toBe("proof_received");
});

test("the BAT: a correction asked through the email's link, then approved", async ({ browser }) => {
  const shop = await browser.newPage();
  await loginAs(shop, staff, `/admin/commandes/${orderId}`);
  await sendBat(shop, "Couleurs vérifiées");

  // Opened from the email, without logging in.
  const visitor = await browser.newPage();
  const link = `/compte/commandes/${orderId}?${signedQuery("order", String(orderId), 3600)}`;
  await visitor.goto(link);
  await expect(visitor.getByTestId("order-status")).toHaveText("BAT à valider");
  await expect(visitor.getByText("Version 1")).toBeVisible();
  await expect(visitor.getByText("Couleurs vérifiées")).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Ouvrir le BAT" })).toBeVisible();
  await visitor.getByRole("button", { name: "Demander une correction" }).click();
  await visitor.getByLabel("Ce qu'il faut corriger").fill("no");
  await visitor.getByRole("button", { name: "Envoyer la demande de correction" }).click();
  await expect(
    visitor.getByText("Expliquez en quelques mots ce qu'il faut corriger."),
  ).toBeVisible();
  await visitor.getByLabel("Ce qu'il faut corriger").fill("Le numéro de téléphone est faux");
  await visitor.getByRole("button", { name: "Envoyer la demande de correction" }).click();
  await expect(
    visitor.getByText("Correction demandée : l'atelier prépare un nouveau BAT."),
  ).toBeVisible();
  await expect(visitor.getByTestId("order-status")).toHaveText("Fichiers en vérification");
  let [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  expect(order.status).toBe("file_check");

  // The shop sees the comment, sends version 2; this time it's approved.
  await shop.reload();
  await expect(shop.getByText("Le client : « Le numéro de téléphone est faux »")).toBeVisible();
  await sendBat(shop, "Numéro corrigé");
  await visitor.goto(link);
  await expect(visitor.getByText("Version 2")).toBeVisible();
  await visitor.getByRole("button", { name: "Valider le BAT" }).click();
  await expect(
    visitor.getByText(/^BAT validé le .+ : la production peut commencer\.$/),
  ).toBeVisible();
  // From now on the files are the shop's.
  await expect(visitor.getByText(/Le BAT est validé : pour changer un fichier/)).toBeVisible();
  await expect(visitor.getByTestId("add-file")).toHaveCount(0);

  [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  expect(order.status).toBe("proof_approved");
  const proofs = await db
    .select({
      version: orderProofs.version,
      status: orderProofs.status,
      comment: orderProofs.comment,
    })
    .from(orderProofs)
    .where(eq(orderProofs.orderId, orderId))
    .orderBy(asc(orderProofs.version));
  expect(proofs).toEqual([
    { version: 1, status: "rejected", comment: "Le numéro de téléphone est faux" },
    { version: 2, status: "approved", comment: null },
  ]);
  await shop.reload();
  await expect(shop.getByText("BAT validé par le client (version 2)")).toBeVisible();
});

test("nobody else opens the order", async ({ page }) => {
  await page.goto(`/compte/commandes/${orderId}`);
  await expect(page).toHaveURL(/\/connexion\?next=%2Fcompte%2Fcommandes%2F/);
  await page.goto(`/compte/commandes/${orderId}?expires=9999999999&signature=${"x".repeat(43)}`);
  await expect(page.getByRole("heading", { name: "Commande introuvable" })).toBeVisible();
  // Signed in as someone else: not theirs.
  await loginAs(page, staff, "/compte");
  await page.goto(`/compte/commandes/${orderId}`);
  await expect(page.getByRole("heading", { name: "Commande introuvable" })).toBeVisible();
  await page.goto("/compte");
  await expect(page.getByRole("link", { name: "Ouvrir le back office" })).toBeVisible();
});

test("ordering the same again puts it back in the cart, priced now", async ({ browser }) => {
  const shop = await browser.newPage();
  await loginAs(shop, admin, `/admin/prix/${rollUpId}`);
  const cell = shop.getByLabel("Prix HT, 1 ex. : 85 × 200 cm · Standard", { exact: true });
  const original = await cell.inputValue();
  const save = async (text: string) => {
    await shop.goto(`/admin/prix/${rollUpId}`);
    await cell.fill(text);
    const button = shop.getByRole("button", { name: "Enregistrer les prix" });
    if (await button.isEnabled()) {
      await button.click();
      await expect(shop.getByText("Aucune modification", { exact: true })).toBeVisible();
    }
  };

  const visitor = await browser.newPage();
  const link = `/compte/commandes/${orderId}?${signedQuery("order", String(orderId), 3600)}`;
  // Without a price, it can't be ordered online.
  await save("");
  await visitor.goto(link);
  await visitor.getByRole("button", { name: "Commander à nouveau" }).click();
  await expect(
    visitor.getByText("Ces produits ne peuvent plus être commandés en ligne : demandez un devis."),
  ).toBeVisible();

  await save("160");
  await visitor.goto(link);
  await visitor.getByRole("button", { name: "Commander à nouveau" }).click();
  await expect(visitor.getByRole("heading", { level: 1, name: "Votre panier" })).toBeVisible();
  const line = visitor.getByRole("listitem", { name: "Roll-up" });
  await expect(line).toContainText(`Fichiers : ceux de la commande ${reference}`);
  const [vat] = await db.select().from(settings).where(eq(settings.key, "vatRateBasisPoints"));
  const ttc = 160_000 + Math.round((160_000 * Number(vat?.value ?? 1900)) / 10000);
  await expect(line).toContainText(formatDinars(ttc));

  await save(original);
});
