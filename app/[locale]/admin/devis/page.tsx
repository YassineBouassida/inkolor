import { QuoteTable } from "@/components/admin/quote-table";
import { Card, PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { quoteSources, quoteStatuses } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { listQuotes, parseQuoteFilters, type QuoteFilters } from "@/lib/admin/quotes";

// Demandes de devis: filters (status, source, dates, archived), search (reference, name, phone),
// 25 per page. The filters are a plain GET form: the URL can be shared or bookmarked.

const selectClass =
  "h-10 w-full rounded-lg border border-line-strong bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function pageHref(filters: QuoteFilters, page: number) {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.status) query.set("statut", filters.status);
  if (filters.source) query.set("origine", filters.source);
  if (filters.from) query.set("du", filters.from);
  if (filters.to) query.set("au", filters.to);
  if (filters.archived) query.set("archives", "1");
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `/admin/devis?${text}` : "/admin/devis";
}

export default async function QuotesPage({ searchParams }: PageProps<"/[locale]/admin/devis">) {
  await requireBackOffice("/admin/devis");
  const filters = parseQuoteFilters(await searchParams);
  const { rows, total, page, pages } = await listQuotes(filters);

  return (
    <>
      <PageHeader title={bt("quotes.title")} />
      <Card className="mb-4">
        <form
          method="get"
          action="/admin/devis"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] lg:items-end"
        >
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="quotes-q">{bt("quotes.search")}</Label>
            <Input
              id="quotes-q"
              name="q"
              type="search"
              defaultValue={filters.q}
              placeholder={bt("quotes.searchPlaceholder")}
              className="h-10"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quotes-status">{bt("quotes.filterStatus")}</Label>
            <select
              id="quotes-status"
              name="statut"
              defaultValue={filters.status ?? ""}
              className={selectClass}
            >
              <option value="">{bt("quotes.allStatuses")}</option>
              {quoteStatuses.map((status) => (
                <option key={status} value={status}>
                  {bt(`status.${status}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quotes-source">{bt("quotes.filterSource")}</Label>
            <select
              id="quotes-source"
              name="origine"
              defaultValue={filters.source ?? ""}
              className={selectClass}
            >
              <option value="">{bt("quotes.allSources")}</option>
              {quoteSources.map((source) => (
                <option key={source} value={source}>
                  {bt(`source.${source}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quotes-from">{bt("quotes.filterFrom")}</Label>
            <Input
              id="quotes-from"
              name="du"
              type="date"
              defaultValue={filters.from}
              className="h-10"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quotes-to">{bt("quotes.filterTo")}</Label>
            <Input
              id="quotes-to"
              name="au"
              type="date"
              defaultValue={filters.to}
              className="h-10"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-1">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="archives"
                value="1"
                defaultChecked={filters.archived}
                className="size-4 accent-brand-purple"
              />
              {bt("quotes.archived")}
            </label>
            <Button type="submit" className="h-10 px-4">
              {bt("quotes.apply")}
            </Button>
            <Link href="/admin/devis" className="text-sm font-medium text-brand-purple underline">
              {bt("quotes.reset")}
            </Link>
          </div>
        </form>
      </Card>

      <p className="mb-3 text-sm text-ink-muted" role="status">
        {bt("quotes.count", { count: total })}
      </p>
      <Card>
        {rows.length === 0 ? (
          <p className="text-ink-muted">{bt("quotes.empty")}</p>
        ) : (
          <QuoteTable rows={rows} />
        )}
      </Card>
      {pages > 1 && (
        <nav
          className="mt-4 flex items-center justify-between gap-3 text-sm"
          aria-label={bt("quotes.title")}
        >
          {page > 1 ? (
            <Link href={pageHref(filters, page - 1)} className="font-semibold text-brand-purple">
              ← {bt("quotes.previous")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-muted">{bt("quotes.page", { page, pages })}</span>
          {page < pages ? (
            <Link href={pageHref(filters, page + 1)} className="font-semibold text-brand-purple">
              {bt("quotes.next")} →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
