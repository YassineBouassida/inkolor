"use server";

import { eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { products } from "@/db/schema";
import { productSchema } from "@/lib/forms/definition";
import { logAction } from "./audit";
import { backOfficeAction } from "./guard";
import { bt } from "./i18n";

// Produits (docs/BACK-OFFICE.md), admin only: show or hide a product, edit its name and summary.
// A text change makes a new version (requests keep theirs) and stops the seed from replacing it.

export type ProductResult = { ok: true } | { ok: false; error: string };

export async function setProductEnabled(id: number, enabled: boolean): Promise<ProductResult> {
  const user = await backOfficeAction({ adminOnly: true });
  if (!Number.isInteger(id)) return { ok: false, error: bt("products.errors.failed") };
  const [result] = await db
    .update(products)
    .set({ enabled: enabled === true })
    .where(eq(products.id, id));
  if (result.affectedRows === 0) return { ok: false, error: bt("products.errors.failed") };
  await logAction({
    userId: user.id,
    action: enabled ? "enabled" : "disabled",
    entityType: "product",
    entityId: id,
  });
  // Menu, catalogue and product pages are cached under "catalog".
  updateTag("catalog");
  return { ok: true };
}

const textsInput = z.object({
  nameFr: z.string().max(150),
  nameAr: z.string().max(150),
  summaryFr: z.string().max(500),
  summaryAr: z.string().max(500),
});

export async function saveProductTexts(
  id: number,
  raw: z.input<typeof textsInput>,
): Promise<ProductResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = textsInput.safeParse(raw);
  if (!parsed.success || !Number.isInteger(id)) {
    return { ok: false, error: bt("products.errors.failed") };
  }
  const input = Object.fromEntries(
    Object.entries(parsed.data).map(([key, value]) => [key, value.trim()]),
  ) as z.infer<typeof textsInput>;
  if (!input.nameFr) return { ok: false, error: bt("products.errors.nameFr") };

  const [row] = await db.select().from(products).where(eq(products.id, id));
  if (!row) return { ok: false, error: bt("products.errors.failed") };
  const localizedText = (fr: string, ar: string) => ({ fr, ...(ar ? { ar } : {}) });
  // An empty summary removes it.
  const rest: Record<string, unknown> = { ...row.schema };
  delete rest.summary;
  const next = {
    ...rest,
    name: localizedText(input.nameFr, input.nameAr),
    ...(input.summaryFr ? { summary: localizedText(input.summaryFr, input.summaryAr) } : {}),
  };
  if (!productSchema.safeParse(next).success) {
    return { ok: false, error: bt("products.errors.invalid") };
  }

  await db
    .update(products)
    .set({
      schema: next as typeof row.schema,
      version: row.version + 1,
      schemaEditedAt: new Date(),
    })
    .where(eq(products.id, id));
  await logAction({
    userId: user.id,
    action: "texts_changed",
    entityType: "product",
    entityId: id,
    data: { version: row.version + 1 },
  });
  updateTag("catalog");
  return { ok: true };
}
