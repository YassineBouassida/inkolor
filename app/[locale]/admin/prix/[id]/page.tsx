import { ArrowLeft, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { PriceEditor } from "@/components/admin/price-editor";
import { PageHeader } from "@/components/admin/ui";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { productPriceTable } from "@/lib/admin/prices";
import { localized } from "@/lib/localized";

// One product's prices (docs/BACK-OFFICE.md, Prix): grid or materials, add-ons, express.

export default async function ProductPricesPage({
  params,
}: PageProps<"/[locale]/admin/prix/[id]">) {
  const { id: raw } = await params;
  await requireBackOffice(`/admin/prix/${raw}`, { adminOnly: true });
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) notFound();
  const table = await productPriceTable(id);
  if (!table) notFound();
  const name = localized(table.product.name, "fr");

  return (
    <>
      <p className="mb-3">
        <Link
          href="/admin/prix"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {bt("prices.back")}
        </Link>
      </p>
      <PageHeader title={bt("prices.editTitle", { name })}>
        <a
          href={`/produits/${table.slug}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ExternalLink className="size-4" aria-hidden />
          {bt("prices.view")}
        </a>
      </PageHeader>
      {!table.enabled && (
        <p className="mb-4 max-w-5xl text-sm text-ink-muted">{bt("prices.hiddenNote")}</p>
      )}
      <div className="max-w-5xl">
        <PriceEditor
          productId={table.id}
          slug={table.slug}
          layout={table.layout}
          rows={table.rows}
        />
      </div>
    </>
  );
}
