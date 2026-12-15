import { expect, test } from "@playwright/test";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "../db/index.ts";
import { auditLog, orderItems, orders } from "../db/schema.ts";
import { signedQuery } from "../lib/storage/signing.ts";
import { removeE2eOrders } from "./cleanup.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// Commandes in the back office (docs/PLAN.md P3.5): the production board, the follow-up (status,
// payment, notes, the customer's email), archiving, search, the order sheet and the dashboard.
// The orders are the test's own ("E2E …"), deleted afterwards with their journal lines.

test.use({ viewport: { width: 1440, height: 1000 } });
const staff = testUser("staff", "E2E Staff tableau");
const stamp = String(Date.now()).slice(-7);
const reference = `CMD-E2E-${stamp}`;
let orderId = 0;

test.beforeAll(async () => {
  await createUsers(staff);
  const [{ id }] = await db
    .insert(orders)
    .values({
      reference,
      name: "E2E Client tableau",
      company: "E2E Atelier Sfax",
      phone: `+2162${stamp}`,
      email: `e2e-tableau-${stamp}@example.com`,
      fulfilment: "pickup",
      paymentMethod: "transfer",
      totalHtMillimes: 150_000,
      vatMillimes: 28_500,
      totalTtcMillimes: 178_500,
      vatBasisPoints: 1900,
      message: "Livraison avant le salon",
      locale: "fr",
    })
    .$returningId();
  orderId = id;
  await db.insert(orderItems).values({
    orderId,
    config: { product: "roll-up" },
    designation: "Roll-up",
    summary: {
      fr: [
        { label: "Format", value: "85 × 200 cm" },
        { label: "Structure", value: "Premium (embase large)" },
      ],
      ar: [],
    },
    quantity: 2,
    totalHtMillimes: 150_000,
  });
});

test.afterAll(async () => {
  await removeE2eOrders();
  await db.delete(auditLog).where(inArray(auditLog.userId, [staff.id]));
  await removeUsers(staff);
});

const column = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("region", { name, exact: true });

test("the board follows an order: status, payment, notes, and the customer told", async ({
  page,
}) => {
  await loginAs(page, staff, "/admin/commandes");
  await expect(column(page, "Nouvelles")).toContainText(reference);
  await expect(column(page, "Nouvelles")).toContainText("E2E Atelier Sfax");
  await expect(column(page, "Nouvelles")).toContainText("Virement · en attente");

  await column(page, "Nouvelles")
    .getByRole("link", { name: new RegExp(reference) })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: reference })).toBeVisible();
  const follow = page.getByRole("region", { name: "Suivi" });
  // "BAT envoyé" only comes from sending a BAT.
  await expect(follow.getByRole("option", { name: "BAT envoyé" })).toBeDisabled();
  await follow.getByLabel("Statut").selectOption({ label: "En production" });
  await follow.getByLabel("Paiement").selectOption({ label: "payé" });
  await follow.getByLabel("Notes internes").fill("Papier en stock, impression jeudi");
  await follow.getByRole("button", { name: "Enregistrer" }).click();
  await expect(follow.getByText("Enregistré")).toBeVisible();

  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  expect(order).toMatchObject({
    status: "production",
    paymentStatus: "paid",
    internalNotes: "Papier en stock, impression jeudi",
  });
  // The customer's email goes after the answer: its journal line follows.
  await expect
    .poll(async () =>
      (
        await db
          .select({ action: auditLog.action })
          .from(auditLog)
          .where(and(eq(auditLog.entityType, "order"), eq(auditLog.entityId, String(orderId))))
      )
        .map((row) => row.action)
        .sort(),
    )
    .toEqual(["notes_changed", "payment_changed", "status_changed", "status_emailed"]);
  await page.reload();
  await expect(page.getByText("Statut : Nouvelle → En production")).toBeVisible();
  await expect(page.getByText("Paiement : en attente → payé")).toBeVisible();

  // The board and the customer's page follow.
  await page.goto("/admin/commandes");
  await expect(column(page, "En production")).toContainText(reference);
  await expect(column(page, "Nouvelles")).not.toContainText(reference);
  const customer = await page.context().browser()!.newPage();
  await customer.goto(
    `/compte/commandes/${orderId}?${signedQuery("order", String(orderId), 3600)}`,
  );
  await expect(customer.getByTestId("order-status")).toHaveText("En production");
  await expect(customer.getByText("Virement bancaire · payée")).toBeVisible();
  await customer.close();
});

test("search, the list, archiving and back", async ({ page }) => {
  await loginAs(page, staff, `/admin/commandes?vue=liste&q=${stamp}`);
  await expect(page.getByText("1 commande", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: new RegExp(reference) }).click();
  await page.getByRole("button", { name: "Archiver" }).click();
  await expect(page.getByText(/· archivée/)).toBeVisible();

  await page.goto("/admin/commandes");
  await expect(page.getByRole("link", { name: new RegExp(reference) })).toHaveCount(0);
  await page.goto(`/admin/commandes?vue=liste&archives=1&q=${stamp}`);
  await page.getByRole("link", { name: new RegExp(reference) }).click();
  await page.getByRole("button", { name: "Sortir des archives" }).click();
  await expect(page.getByText(/· archivée/)).toHaveCount(0);
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  expect(order.archived).toBe(false);
});

test("the order sheet has what to make, for whom, and no price", async ({ page }) => {
  await loginAs(page, staff, `/admin/commandes/${orderId}`);
  await page.getByRole("link", { name: "Fiche de fabrication" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Fiche de fabrication" })).toBeVisible();
  const sheet = page.getByRole("article");
  await expect(sheet).toContainText(reference);
  await expect(sheet).toContainText("1. Roll-up · 2 exemplaires");
  await expect(sheet).toContainText("Premium (embase large)");
  await expect(sheet).toContainText("E2E Client tableau · E2E Atelier Sfax");
  await expect(sheet).toContainText("Retrait à l'atelier");
  await expect(sheet).toContainText("BAT pas encore validé par le client : ne pas imprimer.");
  await expect(sheet).toContainText("Livraison avant le salon");
  await expect(sheet).toContainText("Papier en stock, impression jeudi");
  await expect(sheet).toContainText("Emballé");
  await expect(sheet).not.toContainText("DT");
  await expect(page.getByRole("button", { name: "Imprimer" })).toBeVisible();
  // Printed: no menu.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation", { name: "Back office" })).toBeHidden();
});

test("the dashboard counts the orders in the workshop", async ({ page }) => {
  const others = await db
    .select({ status: orders.status })
    .from(orders)
    .where(and(eq(orders.archived, false), notInArray(orders.id, [orderId])));
  const inWorkshop =
    others.filter((row) => row.status === "proof_approved" || row.status === "production").length +
    1;
  await loginAs(page, staff, "/admin");
  await expect(page.getByRole("link", { name: `À l'atelier ${inWorkshop}` })).toBeVisible();
});
