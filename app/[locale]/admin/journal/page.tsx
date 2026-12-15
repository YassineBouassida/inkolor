import { and, desc, eq, inArray, lt, type SQL } from "drizzle-orm";
import { Card, PageHeader } from "@/components/admin/ui";
import { db } from "@/db";
import { auditLog, portfolioItems, products, quoteRequests, users } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt, formatDateTime } from "@/lib/admin/i18n";
import { actionText } from "@/lib/admin/timeline";
import { localized } from "@/lib/localized";

// Journal (docs/BACK-OFFICE.md), admin only: the audit log, newest first, 50 at a time
// ("Plus anciens" continues from the last entry shown).

const types = ["quote", "order", "portfolio", "setting", "user", "product", "customers"] as const;
const perPage = 50;

export default async function JournalPage({ searchParams }: PageProps<"/[locale]/admin/journal">) {
  await requireBackOffice("/admin/journal", { adminOnly: true });
  const query = await searchParams;
  const one = (key: string) => {
    const value = query[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const type = types.find((t) => t === one("type"));
  const before = Number(one("avant")) || undefined;

  const conditions: SQL[] = [];
  if (type) conditions.push(eq(auditLog.entityType, type));
  if (before) conditions.push(lt(auditLog.id, before));
  const entries = await db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      data: auditLog.data,
      createdAt: auditLog.createdAt,
      userName: users.name,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.userId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(auditLog.id))
    .limit(perPage + 1);
  const page = entries.slice(0, perPage);

  // What each entry is about: a request's reference, a user's or a product's name.
  const ids = (entityType: string) =>
    page.filter((entry) => entry.entityType === entityType).map((entry) => entry.entityId);
  const quoteIds = ids("quote").map(Number).filter(Number.isInteger);
  const productIds = ids("product").map(Number).filter(Number.isInteger);
  const userIds = ids("user");
  const portfolioIds = ids("portfolio").map(Number).filter(Number.isInteger);
  const [quotes, productRows, userRows, portfolioRows] = await Promise.all([
    quoteIds.length
      ? db
          .select({ id: quoteRequests.id, reference: quoteRequests.reference })
          .from(quoteRequests)
          .where(inArray(quoteRequests.id, quoteIds))
      : [],
    productIds.length
      ? db
          .select({ id: products.id, schema: products.schema })
          .from(products)
          .where(inArray(products.id, productIds))
      : [],
    userIds.length
      ? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds))
      : [],
    portfolioIds.length
      ? db
          .select({ id: portfolioItems.id, title: portfolioItems.title })
          .from(portfolioItems)
          .where(inArray(portfolioItems.id, portfolioIds))
      : [],
  ]);
  const portfolioTitles = new Map(
    portfolioRows.map((row) => [String(row.id), localized(row.title, "fr")]),
  );
  const references = new Map(quotes.map((quote) => [String(quote.id), quote.reference]));
  const productNames = new Map(
    productRows.map((row) => [String(row.id), localized(row.schema.name, "fr")]),
  );
  const userNames = new Map(userRows.map((row) => [row.id, row.name]));

  function subject(entry: (typeof page)[number]) {
    switch (entry.entityType) {
      case "quote": {
        const reference = references.get(entry.entityId) ?? `#${entry.entityId}`;
        return (
          <Link
            href={`/admin/devis/${entry.entityId}`}
            className="text-brand-purple hover:underline"
          >
            {bt("journal.entity.quote", { reference })}
          </Link>
        );
      }
      case "order":
        return (
          <Link
            href={`/admin/commandes/${entry.entityId}`}
            className="text-brand-purple hover:underline"
          >
            {bt("journal.entity.order", {
              reference: String(entry.data?.reference ?? `#${entry.entityId}`),
            })}
          </Link>
        );
      case "product":
        return (
          <Link
            href={`/admin/produits/${entry.entityId}`}
            className="text-brand-purple hover:underline"
          >
            {bt("journal.entity.product", {
              name: productNames.get(entry.entityId) ?? entry.entityId,
            })}
          </Link>
        );
      case "user":
        return bt("journal.entity.user", { name: userNames.get(entry.entityId) ?? "—" });
      case "portfolio":
        return (
          <Link
            href={`/admin/realisations/${entry.entityId}`}
            className="text-brand-purple hover:underline"
          >
            {bt("journal.entity.portfolio", {
              name: portfolioTitles.get(entry.entityId) ?? entry.entityId,
            })}
          </Link>
        );
      case "setting":
        return bt("journal.entity.setting");
      case "customers":
        return bt("journal.entity.customers");
      default:
        return entry.entityType;
    }
  }

  const filterHref = (value?: string) =>
    value ? `/admin/journal?type=${value}` : "/admin/journal";

  return (
    <>
      <PageHeader title={bt("journal.title")} />
      <p className="mb-4 text-sm text-ink-muted">{bt("journal.hint")}</p>
      <nav aria-label={bt("journal.filter")} className="mb-4 flex flex-wrap gap-2 text-sm">
        {[undefined, ...types].map((value) => (
          <Link
            key={value ?? "all"}
            href={filterHref(value)}
            aria-current={type === value ? "page" : undefined}
            className="rounded-full border bg-white px-3 py-1.5 font-medium text-ink-soft aria-[current=page]:border-brand-purple aria-[current=page]:bg-purple-tint aria-[current=page]:text-brand-purple"
          >
            {value ? bt(`journal.types.${value}`) : bt("journal.all")}
          </Link>
        ))}
      </nav>
      <Card>
        {page.length === 0 ? (
          <p className="text-ink-muted">{bt("journal.empty")}</p>
        ) : (
          <ol className="divide-y">
            {page.map((entry) => (
              <li key={entry.id} className="grid gap-1 py-2.5 text-sm sm:grid-cols-[170px_1fr]">
                <span className="text-ink-muted">
                  {formatDateTime(entry.createdAt)}
                  <span className="block">{entry.userName ?? bt("journal.system")}</span>
                </span>
                <span>
                  <span className="block font-medium">{subject(entry)}</span>
                  {actionText(entry.entityType, entry.action, entry.data)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <nav
        className="mt-4 flex justify-between text-sm font-semibold"
        aria-label={bt("journal.title")}
      >
        {before ? (
          <Link href={filterHref(type)} className="text-brand-purple">
            ← {bt("journal.previous")}
          </Link>
        ) : (
          <span />
        )}
        {entries.length > perPage && (
          <Link
            href={`/admin/journal?${new URLSearchParams({
              ...(type ? { type } : {}),
              avant: String(page[page.length - 1].id),
            })}`}
            className="text-brand-purple"
          >
            {bt("journal.next")} →
          </Link>
        )}
      </nav>
    </>
  );
}
