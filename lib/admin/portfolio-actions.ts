"use server";

import { and, asc, desc, eq, gt, lt } from "drizzle-orm";
import { updateTag } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { portfolioItems } from "@/db/schema";
import { logAction } from "./audit";
import { backOfficeAction } from "./guard";
import { bt } from "./i18n";
import { getSetting } from "./settings";

// Réalisations (docs/BACK-OFFICE.md), staff and admin: texts, the client's approval, "à la une",
// archive, order. Every change refreshes the public portfolio and goes to the journal.

export type PortfolioResult = { ok: true } | { ok: false; error: string };

const failed = () => ({ ok: false as const, error: bt("portfolio.errors.failed") });

const textsInput = z.object({
  category: z.string().max(50),
  titleFr: z.string().max(150),
  titleAr: z.string().max(150),
  captionFr: z.string().max(300),
  captionAr: z.string().max(300),
  altFr: z.string().max(300),
  altAr: z.string().max(300),
  client: z.string().max(150),
});

export async function savePortfolioTexts(
  id: number,
  raw: z.input<typeof textsInput>,
): Promise<PortfolioResult> {
  const user = await backOfficeAction();
  const parsed = textsInput.safeParse(raw);
  if (!parsed.success || !Number.isInteger(id)) return failed();
  const input = Object.fromEntries(
    Object.entries(parsed.data).map(([key, value]) => [key, value.trim()]),
  ) as z.infer<typeof textsInput>;
  if (!input.titleFr || !input.altFr) return { ok: false, error: bt("portfolio.errors.required") };
  const categories = (await getSetting<{ slug: string }[]>("portfolio.categories")) ?? [];
  if (!categories.some((category) => category.slug === input.category)) return failed();

  const text = (fr: string, ar: string) => ({ fr, ...(ar ? { ar } : {}) });
  const [result] = await db
    .update(portfolioItems)
    .set({
      category: input.category,
      title: text(input.titleFr, input.titleAr),
      caption: input.captionFr ? text(input.captionFr, input.captionAr) : null,
      alt: text(input.altFr, input.altAr),
      client: input.client || null,
      textsEditedAt: new Date(),
    })
    .where(eq(portfolioItems.id, id));
  if (result.affectedRows === 0) return failed();
  await logAction({
    userId: user.id,
    action: "texts_changed",
    entityType: "portfolio",
    entityId: id,
  });
  updateTag("portfolio");
  return { ok: true };
}

const flagActions = {
  clientApproved: ["approved", "unapproved"],
  featured: ["featured", "unfeatured"],
  archived: ["archived", "unarchived"],
} as const;

export async function setPortfolioFlag(
  id: number,
  flag: keyof typeof flagActions,
  value: boolean,
): Promise<PortfolioResult> {
  const user = await backOfficeAction();
  if (!Number.isInteger(id) || !(flag in flagActions)) return failed();
  const [result] = await db
    .update(portfolioItems)
    .set({ [flag]: value === true })
    .where(eq(portfolioItems.id, id));
  if (result.affectedRows === 0) return failed();
  await logAction({
    userId: user.id,
    action: flagActions[flag][value ? 0 : 1],
    entityType: "portfolio",
    entityId: id,
  });
  updateTag("portfolio");
  return { ok: true };
}

/** Swaps an item with its neighbour in the display order. */
export async function movePortfolioItem(
  id: number,
  direction: "up" | "down",
): Promise<PortfolioResult> {
  const user = await backOfficeAction();
  if (!Number.isInteger(id)) return failed();
  const moved = await db.transaction(async (tx) => {
    const [item] = await tx.select().from(portfolioItems).where(eq(portfolioItems.id, id));
    if (!item) return false;
    const [neighbour] = await tx
      .select()
      .from(portfolioItems)
      .where(
        and(
          // The neighbour in the list the team sees: archived photos are listed apart.
          eq(portfolioItems.archived, item.archived),
          direction === "up"
            ? lt(portfolioItems.sortOrder, item.sortOrder)
            : gt(portfolioItems.sortOrder, item.sortOrder),
        ),
      )
      .orderBy(direction === "up" ? desc(portfolioItems.sortOrder) : asc(portfolioItems.sortOrder))
      .limit(1);
    if (!neighbour) return true;
    await tx
      .update(portfolioItems)
      .set({ sortOrder: neighbour.sortOrder })
      .where(and(eq(portfolioItems.id, item.id)));
    await tx
      .update(portfolioItems)
      .set({ sortOrder: item.sortOrder })
      .where(eq(portfolioItems.id, neighbour.id));
    await logAction(
      {
        userId: user.id,
        action: "moved",
        entityType: "portfolio",
        entityId: id,
        data: { direction },
      },
      tx,
    );
    return true;
  });
  if (!moved) return failed();
  updateTag("portfolio");
  return { ok: true };
}
