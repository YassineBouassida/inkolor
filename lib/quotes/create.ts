import { and, asc, desc, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { quoteRequests, settings, uploads, users, type QuoteSource } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import { logAction } from "@/lib/admin/audit";
import { nextReference, referencePrefix } from "./reference";

// Stores a quote request (docs/SUR-MESURE.md §5) from any source: product forms, the contact
// form, and later the configurators, which pass their model and configuration the same way.

export type NewQuoteRequest = {
  source: QuoteSource;
  productId?: number | null;
  modelId?: string | null;
  /** Version of the product or model the configuration was made with. */
  modelVersion?: number | null;
  config: Record<string, unknown> | null;
  quantity: number | null;
  /** Computed on the server, TTC; null = "Sur devis". */
  indicativeTotalMillimes?: number | null;
  city?: string | null;
  address?: string | null;
  name: string;
  company: string | null;
  /** E.164. */
  phone: string;
  email: string | null;
  message: string | null;
  locale: Locale;
  customerId: string | null;
  /** Files uploaded with the request (`uploads` ids). Only free, finished uploads are attached. */
  uploadIds: string[];
};

export function isDuplicateKey(error: unknown) {
  // Drizzle wraps the driver's error: look down the causes.
  for (let current = error; current && typeof current === "object";) {
    if ((current as { code?: string }).code === "ER_DUP_ENTRY") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export async function createQuoteRequest(input: NewQuoteRequest) {
  const { uploadIds, ...request } = input;
  // Two requests at the same moment can pick the same next reference: the unique index refuses
  // the second, which tries again with the following number.
  for (let attempt = 1; ; attempt++) {
    try {
      const created = await db.transaction(async (tx) => {
        const prefix = referencePrefix();
        const [last] = await tx
          .select({ reference: quoteRequests.reference })
          .from(quoteRequests)
          .where(like(quoteRequests.reference, `${prefix}%`))
          .orderBy(
            desc(sql`char_length(${quoteRequests.reference})`),
            desc(quoteRequests.reference),
          )
          .limit(1);
        const reference = nextReference(prefix, last?.reference ?? null);
        const [{ id }] = await tx
          .insert(quoteRequests)
          .values({ ...request, reference })
          .$returningId();
        if (uploadIds.length > 0) {
          await tx
            .update(uploads)
            .set({ quoteRequestId: id })
            .where(
              and(
                inArray(uploads.id, uploadIds),
                isNull(uploads.quoteRequestId),
                eq(uploads.status, "uploaded"),
              ),
            );
        }
        // First line of the request's timeline in the back office.
        await logAction(
          {
            userId: null,
            action: "created",
            entityType: "quote",
            entityId: id,
            data: { reference },
          },
          tx,
        );
        return { id, reference };
      });
      const files = await db
        .select({ name: uploads.originalName })
        .from(uploads)
        .where(eq(uploads.quoteRequestId, created.id))
        .orderBy(asc(uploads.createdAt));
      return { ...created, files: files.map((file) => file.name) };
    } catch (error) {
      if (attempt < 5 && isDuplicateKey(error)) continue;
      throw error;
    }
  }
}

/**
 * Who gets the "new request" email: the `notifications.recipients` setting (set in the back
 * office, P1.12), or else every active admin.
 */
export async function quoteRecipients() {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, "notifications.recipients"));
  const listed = Array.isArray(row?.value)
    ? row.value.filter((email): email is string => typeof email === "string" && email.includes("@"))
    : [];
  if (listed.length > 0) return listed;
  const admins = await db
    .select({ email: users.email })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.active, true)));
  return admins.map((admin) => admin.email);
}
