"use server";

import { and, eq, inArray } from "drizzle-orm";
import { updateTag } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { priceKinds, priceUnits, productPrices } from "@/db/schema";
import type { PriceRow } from "@/lib/pricing/price";
import { logAction } from "./audit";
import { backOfficeAction } from "./guard";
import { bt } from "./i18n";
import { checkRow } from "./price-layout";
import { productPriceTable } from "./prices";

// Prix (docs/BACK-OFFICE.md), admin only. The editor sends the product's whole table; each row
// is checked against the product (lib/admin/price-layout.ts), then the table is replaced in one
// transaction. Rows that no longer fit the product (an option removed since) are dropped.

export type PricesResult =
  { ok: true; added: number; changed: number; removed: number } | { ok: false; error: string };

const rowsInput = z
  .array(
    z.object({
      kind: z.enum(priceKinds),
      combo: z.string().max(255),
      quantity: z.number().int().min(0),
      unit: z.enum(priceUnits),
      amount: z.number().int(),
    }),
  )
  .max(20_000);

const cell = (row: Pick<PriceRow, "kind" | "combo" | "quantity">) =>
  `${row.kind}|${row.combo}|${row.quantity}`;

export async function savePrices(productId: number, raw: PriceRow[]): Promise<PricesResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = rowsInput.safeParse(raw);
  const table = Number.isInteger(productId) ? await productPriceTable(productId) : null;
  if (!parsed.success || !table) return { ok: false, error: bt("prices.errors.failed") };
  const rows = parsed.data;
  if (!rows.every((row) => checkRow(table.layout, row))) {
    return { ok: false, error: bt("prices.errors.invalid") };
  }
  const wanted = new Map(rows.map((row) => [cell(row), row]));
  if (wanted.size !== rows.length) return { ok: false, error: bt("prices.errors.invalid") };

  let added = 0;
  let changed = 0;
  let removed = 0;
  await db.transaction(async (tx) => {
    const current = await tx
      .select()
      .from(productPrices)
      .where(eq(productPrices.productId, productId));
    // A changed cell is replaced: deleted, then inserted with the rest, in batches.
    const drop: number[] = [];
    const insert: PriceRow[] = [];
    for (const row of current) {
      const next = wanted.get(cell(row));
      wanted.delete(cell(row));
      if (!next) {
        drop.push(row.id);
        removed++;
      } else if (next.amount !== row.amount || next.unit !== row.unit) {
        drop.push(row.id);
        insert.push(next);
        changed++;
      }
    }
    added = wanted.size;
    insert.push(...wanted.values());
    for (let start = 0; start < drop.length; start += 500) {
      await tx
        .delete(productPrices)
        .where(
          and(
            eq(productPrices.productId, productId),
            inArray(productPrices.id, drop.slice(start, start + 500)),
          ),
        );
    }
    for (let start = 0; start < insert.length; start += 500) {
      await tx
        .insert(productPrices)
        .values(
          insert
            .slice(start, start + 500)
            .map((row) => ({ ...row, productId, updatedBy: user.id })),
        );
    }
  });
  if (added + changed + removed > 0) {
    await logAction({
      userId: user.id,
      action: "prices_changed",
      entityType: "product",
      entityId: productId,
      data: { added, changed, removed },
    });
    // The product forms price from the cached table (lib/pricing/tables.ts).
    updateTag("prices");
  }
  return { ok: true, added, changed, removed };
}
