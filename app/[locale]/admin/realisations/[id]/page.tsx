import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import {
  PortfolioArchive,
  PortfolioFlag,
  PortfolioTextsForm,
} from "@/components/admin/portfolio-controls";
import { Card, PageHeader } from "@/components/admin/ui";
import { db } from "@/db";
import { portfolioItems, type Localized } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { getSetting } from "@/lib/admin/settings";
import { localized } from "@/lib/localized";

// One portfolio photo: the client's approval, "à la une", texts in French and Arabic, archive.

export default async function PortfolioItemPage({
  params,
}: PageProps<"/[locale]/admin/realisations/[id]">) {
  const { id: raw } = await params;
  await requireBackOffice(`/admin/realisations/${raw}`);
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) notFound();
  const [[item], categories] = await Promise.all([
    db.select().from(portfolioItems).where(eq(portfolioItems.id, id)),
    getSetting<{ slug: string; label: Localized }[]>("portfolio.categories"),
  ]);
  if (!item) notFound();

  return (
    <>
      <p className="mb-3">
        <Link
          href="/admin/realisations"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {bt("portfolio.back")}
        </Link>
      </p>
      <PageHeader title={bt("portfolio.editTitle")} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-start">
        <div className="space-y-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- private until approved */}
          <img
            src={item.file}
            alt={localized(item.alt, "fr")}
            className="max-h-[420px] w-full rounded-xl border bg-white object-contain"
          />
          <Card>
            <div className="space-y-3">
              <PortfolioFlag
                id={item.id}
                flag="clientApproved"
                label={bt("portfolio.approvedLabel")}
                value={item.clientApproved}
              />
              <PortfolioFlag
                id={item.id}
                flag="featured"
                label={bt("portfolio.featuredLabel")}
                value={item.featured}
              />
              <PortfolioArchive id={item.id} archived={item.archived} />
            </div>
          </Card>
        </div>
        <Card>
          <PortfolioTextsForm
            id={item.id}
            categories={(categories ?? []).map((category) => ({
              slug: category.slug,
              label: localized(category.label, "fr"),
            }))}
            values={{
              category: item.category,
              titleFr: item.title.fr,
              titleAr: item.title.ar ?? "",
              captionFr: item.caption?.fr ?? "",
              captionAr: item.caption?.ar ?? "",
              altFr: item.alt.fr,
              altAr: item.alt.ar ?? "",
              client: item.client ?? "",
            }}
          />
        </Card>
      </div>
    </>
  );
}
