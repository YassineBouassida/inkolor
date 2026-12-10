import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { FormPreview } from "@/components/product-form/form-preview";
import type { Locale } from "@/i18n/routing";
import { getFormCatalog, getProduct, getProductSlugs } from "@/lib/catalog";
import { devPagesEnabled } from "@/lib/dev-pages";
import { localized } from "@/lib/localized";

// Dev only (404 in production, see devPagesEnabled): every product's form, before the product
// pages exist (P1.8). The e2e tests use it.

export async function generateStaticParams() {
  return (await getProductSlugs()).map((slug) => ({ slug }));
}

export const metadata = { robots: { index: false, follow: false } };

export default async function FormPreviewPage({
  params,
}: PageProps<"/[locale]/dev/formulaires/[slug]">) {
  if (!devPagesEnabled()) notFound();
  const { locale, slug } = await params;
  setRequestLocale(locale as Locale);
  const [found, catalog] = await Promise.all([getProduct(slug), getFormCatalog()]);
  if (!found) notFound();

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">
      <h1 className="mb-6 text-3xl font-bold">{localized(found.product.name, locale)}</h1>
      <FormPreview product={found.product} catalog={catalog} />
    </div>
  );
}
