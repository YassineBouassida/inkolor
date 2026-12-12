"use server";

import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { quoteLines, quoteRequests } from "@/db/schema";
import { logAction } from "@/lib/admin/audit";
import { vatBasisPoints } from "@/lib/admin/settings";
import { sendEmail } from "@/lib/email";
import { quoteTotals } from "@/lib/money";
import { siteUrl } from "@/lib/site-url";
import { quoteRecipients } from "./create";
import { quoteAcceptedEmail } from "./emails";
import { verifyQuoteLink } from "./link";

// "Accepter le devis", from the link in the customer's email: only a quote that was sent can be
// accepted, and only through its signed link. The shop is told by email.

export type AcceptResult =
  { ok: true } | { ok: false; error: "invalid" | "unavailable" | "server" };

export async function acceptQuote(input: {
  id: number;
  expires: string;
  signature: string;
}): Promise<AcceptResult> {
  if (!Number.isInteger(input.id) || !verifyQuoteLink(String(input.id), input)) {
    return { ok: false, error: "invalid" };
  }
  const [quote] = await db.select().from(quoteRequests).where(eq(quoteRequests.id, input.id));
  if (!quote) return { ok: false, error: "invalid" };
  if (quote.status === "accepted") return { ok: true };
  if (quote.status !== "quote_sent" || quote.archived) return { ok: false, error: "unavailable" };

  try {
    const changed = await db.transaction(async (tx) => {
      const [result] = await tx
        .update(quoteRequests)
        .set({ status: "accepted" })
        .where(and(eq(quoteRequests.id, quote.id), eq(quoteRequests.status, "quote_sent")));
      if (result.affectedRows === 0) return false;
      const entry = { userId: null, entityType: "quote", entityId: quote.id } as const;
      await logAction(
        { ...entry, action: "status_changed", data: { from: "quote_sent", to: "accepted" } },
        tx,
      );
      await logAction({ ...entry, action: "quote_accepted" }, tx);
      return true;
    });
    if (!changed) return { ok: true };
  } catch (error) {
    console.error(`Quote ${quote.reference}: accepting failed.`, error);
    return { ok: false, error: "server" };
  }

  after(async () => {
    try {
      const to = await quoteRecipients();
      if (to.length === 0) return;
      const lines = await db
        .select()
        .from(quoteLines)
        .where(eq(quoteLines.quoteRequestId, quote.id));
      const { ttc } = quoteTotals(lines, await vatBasisPoints());
      await sendEmail(
        quoteAcceptedEmail({
          to,
          name: quote.name,
          reference: quote.reference,
          totalTtcMillimes: ttc,
          adminUrl: `${siteUrl}/admin/devis/${quote.id}`,
        }),
      );
    } catch (error) {
      console.error(`Quote ${quote.reference}: the "accepted" email failed.`, error);
    }
  });
  return { ok: true };
}
