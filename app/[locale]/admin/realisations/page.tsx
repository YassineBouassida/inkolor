import { asc, eq } from "drizzle-orm";
import { PortfolioMove, PortfolioUpload } from "@/components/admin/portfolio-controls";
import { PageHeader } from "@/components/admin/ui";
import { db } from "@/db";
import { portfolioItems, type Localized } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { getSetting } from "@/lib/admin/settings";
import { localized } from "@/lib/localized";

// Réalisations (docs/BACK-OFFICE.md): every photo in display order, with the client's approval
// (only approved ones are public), "à la une" and the order. Archived photos on request.

export default async function PortfolioPage({
  searchParams,
}: PageProps<"/[locale]/admin/realisations">) {
  await requireBackOffice("/admin/realisations");
  const { archives } = await searchParams;
  const showArchived = archives === "1";
  const [items, categories] = await Promise.all([
    db
      .select()
      .from(portfolioItems)
      .where(eq(portfolioItems.archived, showArchived))
      .orderBy(asc(portfolioItems.sortOrder), asc(portfolioItems.id)),
    getSetting<{ slug: string; label: Localized }[]>("portfolio.categories"),
  ]);
  const categoryLabel = new Map(
    (categories ?? []).map((category) => [category.slug, localized(category.label, "fr")]),
  );

  return (
    <>
      <PageHeader title={bt("portfolio.title")}>
        <Link
          href={showArchived ? "/admin/realisations" : "/admin/realisations?archives=1"}
          className="self-center text-sm font-medium text-brand-purple underline"
        >
          {showArchived ? bt("portfolio.hideArchived") : bt("portfolio.showArchived")}
        </Link>
      </PageHeader>
      <p className="mb-4 text-sm text-ink-muted">{bt("portfolio.hint")}</p>
      <div className="mb-6">
        <PortfolioUpload />
      </div>
      {items.length === 0 ? (
        <p className="text-ink-muted">{bt("portfolio.empty")}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => {
            const title = localized(item.title, "fr");
            return (
              <li
                key={item.id}
                aria-label={title}
                className="flex flex-col overflow-hidden rounded-xl border bg-white"
              >
                {/* A plain <img>: the optimizer can't see unapproved photos (no session). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.file}
                  alt={localized(item.alt, "fr")}
                  loading="lazy"
                  className="aspect-[4/3] w-full bg-paper object-cover"
                />
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <p className="font-medium">{title}</p>
                  <p className="text-xs text-ink-muted">
                    {categoryLabel.get(item.category) ?? item.category}
                  </p>
                  <p className="flex flex-wrap gap-1.5 text-xs font-medium">
                    <span
                      className={
                        item.clientApproved
                          ? "rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800"
                          : "rounded-full bg-amber-50 px-2 py-0.5 text-amber-900"
                      }
                    >
                      {item.clientApproved ? bt("portfolio.approved") : bt("portfolio.notApproved")}
                    </span>
                    {item.featured && (
                      <span className="rounded-full bg-purple-tint px-2 py-0.5 text-brand-purple">
                        {bt("portfolio.featured")}
                      </span>
                    )}
                    {item.archived && (
                      <span className="rounded-full bg-paper px-2 py-0.5 text-ink-muted">
                        {bt("portfolio.archived")}
                      </span>
                    )}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                    <Link
                      href={`/admin/realisations/${item.id}`}
                      className="text-sm font-semibold text-brand-purple underline"
                    >
                      {bt("portfolio.edit")}
                    </Link>
                    {!showArchived && <PortfolioMove id={item.id} title={title} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
