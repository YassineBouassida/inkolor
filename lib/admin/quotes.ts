import { and, asc, count, desc, eq, gte, inArray, like, lt, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  configModels,
  products,
  quoteLines,
  quoteRequests,
  quoteSources,
  quoteStatuses,
  uploads,
  users,
} from "@/db/schema";
import { localized } from "@/lib/localized";
import { normalizePhone } from "@/lib/shop";

// Quote requests for the back office (docs/BACK-OFFICE.md, Demandes de devis).

export type QuoteStatus = (typeof quoteStatuses)[number];
export type QuoteSource = (typeof quoteSources)[number];

export const pageSize = 25;

/** Counters of the dashboard, archived requests left out. */
export async function quoteCounts() {
  const rows = await db
    .select({ status: quoteRequests.status, total: count() })
    .from(quoteRequests)
    .where(eq(quoteRequests.archived, false))
    .groupBy(quoteRequests.status);
  const byStatus = new Map(rows.map((row) => [row.status, row.total]));
  return (status: QuoteStatus) => byStatus.get(status) ?? 0;
}

export type QuoteFilters = {
  q?: string;
  status?: QuoteStatus;
  source?: QuoteSource;
  /** "YYYY-MM-DD", inclusive. */
  from?: string;
  to?: string;
  archived?: boolean;
  page?: number;
};

/** Reads the list's filters from the URL, ignoring anything unexpected. */
export function parseQuoteFilters(params: Record<string, string | string[] | undefined>) {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
  };
  const day = (value: string | undefined) =>
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
  const status = one("statut");
  const source = one("origine");
  return {
    q: one("q")?.slice(0, 100),
    status: quoteStatuses.find((s) => s === status),
    source: quoteSources.find((s) => s === source),
    from: day(one("du")),
    to: day(one("au")),
    archived: one("archives") === "1",
    page: Math.max(1, Number(one("page")) || 1),
  } satisfies QuoteFilters;
}

function where(filters: QuoteFilters) {
  const conditions: SQL[] = [eq(quoteRequests.archived, filters.archived ?? false)];
  if (filters.status) conditions.push(eq(quoteRequests.status, filters.status));
  if (filters.source) conditions.push(eq(quoteRequests.source, filters.source));
  // Dates are typed in Tunis time (UTC+1, no summer time): stored dates are UTC.
  if (filters.from)
    conditions.push(gte(quoteRequests.createdAt, new Date(`${filters.from}T00:00:00+01:00`)));
  if (filters.to) {
    const end = new Date(`${filters.to}T00:00:00+01:00`);
    end.setUTCDate(end.getUTCDate() + 1);
    conditions.push(lt(quoteRequests.createdAt, end));
  }
  if (filters.q) {
    const text = `%${filters.q.replace(/[\\%_]/g, "\\$&")}%`;
    const phone = normalizePhone(filters.q);
    const digits = filters.q.replace(/\D/g, "");
    const search = [
      like(quoteRequests.reference, text),
      like(quoteRequests.name, text),
      like(quoteRequests.company, text),
    ];
    if (phone) search.push(eq(quoteRequests.phone, phone));
    else if (digits.length >= 4) search.push(like(quoteRequests.phone, `%${digits}%`));
    conditions.push(or(...search) as SQL);
  }
  return and(...conditions);
}

/** What was asked for, in a few words: the product, or what the contact form said. */
function subjectOf(row: { productName: unknown; config: Record<string, unknown> | null }) {
  if (row.productName) return localized(row.productName as { fr: string }, "fr");
  // The configurators store their subject with the request (lib/quotes/configurator-actions.ts).
  if (typeof row.config?.subject === "string") return row.config.subject;
  return row.config?.product === "autre" ? "Autre projet" : null;
}

export async function listQuotes(filters: QuoteFilters) {
  const condition = where(filters);
  const [{ total }] = await db.select({ total: count() }).from(quoteRequests).where(condition);
  const page = Math.min(filters.page ?? 1, Math.max(1, Math.ceil(total / pageSize)));
  const rows = await db
    .select({
      id: quoteRequests.id,
      reference: quoteRequests.reference,
      createdAt: quoteRequests.createdAt,
      name: quoteRequests.name,
      company: quoteRequests.company,
      phone: quoteRequests.phone,
      source: quoteRequests.source,
      status: quoteRequests.status,
      quantity: quoteRequests.quantity,
      indicativeTotalMillimes: quoteRequests.indicativeTotalMillimes,
      config: quoteRequests.config,
      productSchema: products.schema,
      assigneeName: users.name,
    })
    .from(quoteRequests)
    .leftJoin(products, eq(products.id, quoteRequests.productId))
    .leftJoin(users, eq(users.id, quoteRequests.assignedTo))
    .where(condition)
    .orderBy(desc(quoteRequests.createdAt), desc(quoteRequests.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    rows: rows.map(({ productSchema, config, ...row }) => ({
      ...row,
      subject: subjectOf({ productName: productSchema?.name, config }),
    })),
  };
}

/** One request with its product, files, price lines and assignee. */
export async function getQuote(id: number) {
  const [row] = await db
    .select({
      quote: quoteRequests,
      productSchema: products.schema,
      productSlug: products.slug,
      productVersion: products.version,
      modelOptions: configModels.options,
    })
    .from(quoteRequests)
    .leftJoin(products, eq(products.id, quoteRequests.productId))
    .leftJoin(configModels, eq(configModels.id, quoteRequests.modelId))
    .where(eq(quoteRequests.id, id));
  if (!row) return null;
  const [files, lines] = await Promise.all([
    db
      .select({
        id: uploads.id,
        name: uploads.originalName,
        purpose: uploads.purpose,
        status: uploads.status,
        sizeBytes: uploads.sizeBytes,
        checks: uploads.checks,
        face: uploads.face,
        createdAt: uploads.createdAt,
      })
      .from(uploads)
      .where(eq(uploads.quoteRequestId, id))
      .orderBy(asc(uploads.createdAt)),
    db
      .select()
      .from(quoteLines)
      .where(eq(quoteLines.quoteRequestId, id))
      .orderBy(asc(quoteLines.position), asc(quoteLines.id)),
  ]);
  return {
    ...row.quote,
    subject: subjectOf({ productName: row.productSchema?.name, config: row.quote.config }),
    productSlug: row.productSlug,
    productVersion: row.productVersion,
    /** The product as stored now (the request keeps the version it was made with). */
    productDefinition: row.productSchema,
    /** A configurator's model as stored now (board thicknesses for the 3D). */
    modelOptions: row.modelOptions,
    files,
    lines,
  };
}

/** People a request can be assigned to: the shop's active team. */
export async function teamMembers() {
  return db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(inArray(users.role, ["admin", "staff"]), eq(users.active, true)))
    .orderBy(asc(users.name));
}
