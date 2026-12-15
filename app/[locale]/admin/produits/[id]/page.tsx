import { ArrowLeft, ExternalLink, Tags } from "lucide-react";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ProductTextsForm, ProductToggle } from "@/components/admin/product-editors";
import { Card, PageHeader } from "@/components/admin/ui";
import { db } from "@/db";
import { products } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import type { Localized } from "@/lib/forms/definition";
import { localized } from "@/lib/localized";

// One product's texts (docs/BACK-OFFICE.md, Produits). The form's options stay in the seed for
// now: editing them needs the schema editor with live preview (later).

export default async function ProductPage({ params }: PageProps<"/[locale]/admin/produits/[id]">) {
  const { id: raw } = await params;
  await requireBackOffice(`/admin/produits/${raw}`, { adminOnly: true });
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) notFound();
  const [product] = await db.select().from(products).where(eq(products.id, id));
  if (!product) notFound();
  const name = localized(product.schema.name, "fr");
  const summary = (product.schema as { summary?: Localized }).summary;

  return (
    <>
      <p className="mb-3">
        <Link
          href="/admin/produits"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {bt("products.back")}
        </Link>
      </p>
      <PageHeader title={bt("products.editTitle", { name })}>
        {(product.schema.pricing as { mode?: string } | undefined)?.mode !== "quote" && (
          <Link
            href={`/admin/prix/${product.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
          >
            <Tags className="size-4" aria-hidden />
            {bt("products.prices")}
          </Link>
        )}
        <a
          href={`/produits/${product.slug}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ExternalLink className="size-4" aria-hidden />
          {bt("products.view")}
        </a>
      </PageHeader>
      <div className="max-w-3xl space-y-4">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">{bt("products.enabled")}</span>
            <ProductToggle id={product.id} name={name} enabled={product.enabled} />
          </div>
        </Card>
        <Card>
          <ProductTextsForm
            id={product.id}
            values={{
              nameFr: product.schema.name.fr,
              nameAr: product.schema.name.ar ?? "",
              summaryFr: summary?.fr ?? "",
              summaryAr: summary?.ar ?? "",
            }}
          />
          <p className="mt-4 text-xs text-ink-muted">
            {bt("products.versionNote", { next: product.version + 1 })}
          </p>
          <p className="mt-1 text-xs text-ink-muted">{bt("products.optionsLater")}</p>
        </Card>
      </div>
    </>
  );
}
