"use server";

import { and, count, eq, inArray } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { quoteLines, quoteRequests, quoteStatuses, users } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { parseDinars, quoteTotals } from "@/lib/money";
import { quoteSentEmail } from "@/lib/quotes/emails";
import { quoteLink } from "@/lib/quotes/link";
import { getSiteData } from "@/lib/site-data";
import { readFileBytes } from "@/lib/storage";
import { logAction } from "./audit";
import { backOfficeAction } from "./guard";
import { generateQuotePdf, latestQuotePdf } from "./quote-pdf";
import { vatBasisPoints } from "./settings";

// What the team does on a quote request (docs/BACK-OFFICE.md, detail): follow-up, price lines,
// archive. Every change is checked here and written to the request's timeline.

export type ActionResult = { ok: true } | { ok: false; error: "invalid" | "notFound" | "server" };

const followUp = z.object({
  status: z.enum(quoteStatuses),
  assignedTo: z.string().max(255).nullable(),
  internalNotes: z.string().max(10_000),
});

export async function updateQuoteFollowUp(
  id: number,
  input: z.input<typeof followUp>,
): Promise<ActionResult> {
  const user = await backOfficeAction();
  const parsed = followUp.safeParse(input);
  if (!parsed.success || !Number.isInteger(id)) return { ok: false, error: "invalid" };
  const next = parsed.data;
  const [quote] = await db.select().from(quoteRequests).where(eq(quoteRequests.id, id));
  if (!quote) return { ok: false, error: "notFound" };

  let assignee: { id: string; name: string } | null = null;
  if (next.assignedTo) {
    [assignee] = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(
        and(
          eq(users.id, next.assignedTo),
          inArray(users.role, ["admin", "staff"]),
          eq(users.active, true),
        ),
      );
    if (!assignee) return { ok: false, error: "invalid" };
  }
  const notes = next.internalNotes.trim() || null;

  await db.transaction(async (tx) => {
    await tx
      .update(quoteRequests)
      .set({ status: next.status, assignedTo: assignee?.id ?? null, internalNotes: notes })
      .where(eq(quoteRequests.id, id));
    const log = (action: string, data?: Record<string, unknown>) =>
      logAction({ userId: user.id, action, entityType: "quote", entityId: id, data }, tx);
    if (quote.status !== next.status) {
      await log("status_changed", { from: quote.status, to: next.status });
    }
    if (quote.assignedTo !== (assignee?.id ?? null)) {
      await log("assigned", { to: assignee?.name ?? null });
    }
    if ((quote.internalNotes ?? null) !== notes) await log("notes_changed");
  });
  return { ok: true };
}

const line = z.object({
  designation: z.string().trim().min(1).max(500),
  quantity: z.coerce.number().int().min(1).max(10_000_000),
  unitPrice: z.string().max(30),
});

export async function saveQuoteLines(
  id: number,
  input: z.input<typeof line>[],
): Promise<ActionResult> {
  const user = await backOfficeAction();
  const parsed = z.array(line).max(100).safeParse(input);
  if (!parsed.success || !Number.isInteger(id)) return { ok: false, error: "invalid" };
  const lines = parsed.data.map((entry, position) => ({
    position,
    designation: entry.designation,
    quantity: entry.quantity,
    unitPriceMillimes: parseDinars(entry.unitPrice),
  }));
  if (lines.some((entry) => entry.unitPriceMillimes === null))
    return { ok: false, error: "invalid" };
  const [quote] = await db
    .select({ id: quoteRequests.id })
    .from(quoteRequests)
    .where(eq(quoteRequests.id, id));
  if (!quote) return { ok: false, error: "notFound" };

  const rows = lines.map((entry) => ({
    ...entry,
    unitPriceMillimes: entry.unitPriceMillimes as number,
    quoteRequestId: id,
  }));
  const { ht } = quoteTotals(rows, await vatBasisPoints());
  await db.transaction(async (tx) => {
    await tx.delete(quoteLines).where(eq(quoteLines.quoteRequestId, id));
    if (rows.length > 0) await tx.insert(quoteLines).values(rows);
    await logAction(
      {
        userId: user.id,
        action: "lines_changed",
        entityType: "quote",
        entityId: id,
        data: { totalHt: ht },
      },
      tx,
    );
  });
  return { ok: true };
}

/** "Nothing deleted for real": a request is archived, and can come back. */
export async function setQuoteArchived(id: number, archived: boolean): Promise<ActionResult> {
  const user = await backOfficeAction();
  if (!Number.isInteger(id)) return { ok: false, error: "invalid" };
  const result = await db
    .update(quoteRequests)
    .set({ archived: archived === true })
    .where(eq(quoteRequests.id, id));
  if (result[0].affectedRows === 0) return { ok: false, error: "notFound" };
  await logAction({
    userId: user.id,
    action: archived ? "archived" : "unarchived",
    entityType: "quote",
    entityId: id,
  });
  return { ok: true };
}

export type QuoteSendResult =
  { ok: true } | { ok: false; error: "notFound" | "noLines" | "noEmail" | "noPdf" | "server" };

/** "Générer le devis PDF": a new PDF from the current lines, attached to the request. */
export async function createQuotePdf(id: number): Promise<QuoteSendResult> {
  const user = await backOfficeAction();
  if (!Number.isInteger(id)) return { ok: false, error: "notFound" };
  const [{ total }] = await db
    .select({ total: count() })
    .from(quoteLines)
    .where(eq(quoteLines.quoteRequestId, id));
  if (total === 0) return { ok: false, error: "noLines" };
  try {
    const pdf = await generateQuotePdf(id, user.id);
    if (!pdf) return { ok: false, error: "notFound" };
    await logAction({ userId: user.id, action: "quote_pdf", entityType: "quote", entityId: id });
    return { ok: true };
  } catch (error) {
    console.error(`Quote ${id}: the PDF failed.`, error);
    return { ok: false, error: "server" };
  }
}

/** "Envoyer par email": the latest PDF, the totals and the link to accept it. */
export async function emailQuote(id: number): Promise<QuoteSendResult> {
  const user = await backOfficeAction();
  if (!Number.isInteger(id)) return { ok: false, error: "notFound" };
  const [quote] = await db.select().from(quoteRequests).where(eq(quoteRequests.id, id));
  if (!quote) return { ok: false, error: "notFound" };
  if (!quote.email) return { ok: false, error: "noEmail" };
  const pdf = await latestQuotePdf(id);
  if (!pdf) return { ok: false, error: "noPdf" };
  const lines = await db.select().from(quoteLines).where(eq(quoteLines.quoteRequestId, id));
  const { ttc } = quoteTotals(lines, await vatBasisPoints());
  try {
    const { contact } = await getSiteData();
    await sendEmail(
      quoteSentEmail(
        {
          to: quote.email,
          locale: quote.locale,
          name: quote.name,
          reference: quote.reference,
          totalTtcMillimes: ttc,
          link: quoteLink(id, quote.locale),
          pdf: await readFileBytes(pdf.storageKey),
        },
        { phones: contact.phones },
      ),
    );
  } catch (error) {
    console.error(`Quote ${quote.reference}: the email failed.`, error);
    return { ok: false, error: "server" };
  }
  await db.transaction(async (tx) => {
    // Sending the quote moves a new or studied request on; later statuses stay as they are.
    if (quote.status === "new" || quote.status === "studying") {
      await tx.update(quoteRequests).set({ status: "quote_sent" }).where(eq(quoteRequests.id, id));
      await logAction(
        {
          userId: user.id,
          action: "status_changed",
          entityType: "quote",
          entityId: id,
          data: { from: quote.status, to: "quote_sent" },
        },
        tx,
      );
    }
    await logAction(
      {
        userId: user.id,
        action: "quote_emailed",
        entityType: "quote",
        entityId: id,
        data: { to: quote.email },
      },
      tx,
    );
  });
  return { ok: true };
}
