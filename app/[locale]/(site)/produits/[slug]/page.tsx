import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import {
  Breadcrumb,
  ContactBand,
  FileRulesAnswer,
  StepsAndQuestions,
} from "@/components/category/category-sections";
import { containerClass } from "@/components/home/section";
import { ProductOrder } from "@/components/product-form/product-order";
import type { ProductDefinition } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getFormCatalog, getProduct, getProductSlugs } from "@/lib/catalog";
import { fileRules } from "@/lib/category-pages";
import { localized } from "@/lib/localized";
import { getSiteData } from "@/lib/site-data";

// A product page (docs/PLAN.md P1.8): its form with the format preview, then its file rules and
// questions. Phase 1: every product is "Sur devis".

export async function generateStaticParams() {
  return (await getProductSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/produits/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const found = await getProduct(slug);
  if (!found) return {};
  const t = await getTranslations({ locale: locale as Locale, namespace: "Product" });
  const name = localized(found.product.name, locale);
  const path = `/produits/${slug}`;
  return {
    title: { absolute: `${name} | INK'OLORS` },
    description: found.product.summary
      ? localized(found.product.summary, locale)
      : t("metaDescription", { product: name }),
    alternates: {
      canonical: locale === "fr" ? path : `/${locale}${path}`,
      languages: { fr: path, ar: `/ar${path}` },
    },
  };
}

export default async function ProductPage({ params }: PageProps<"/[locale]/produits/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as Locale);
  const [found, catalog, { contact }] = await Promise.all([
    getProduct(slug),
    getFormCatalog(),
    getSiteData(),
  ]);
  if (!found) notFound();
  const { product } = found;
  const t = await getTranslations("Product");
  const category = await getTranslations("Category");
  const home = await getTranslations("Home.faq.items");
  const name = localized(product.name, locale);

  const files = fileRules([product as ProductDefinition]);
  const questions = [
    {
      key: "files",
      q: category("faq.files.q"),
      a: (
        <FileRulesAnswer
          accept={files.accept}
          optional={files.optional}
          rules={files.rules.map((rule) => ({ ...rule, productName: name }))}
        />
      ),
    },
    { key: "proof", q: home("proof.q"), a: <p>{home("proof.a")}</p> },
    { key: "delays", q: category("faq.delays.q"), a: <p>{category("faq.delays.a")}</p> },
  ];

  return (
    <>
      <div className={cn(containerClass, "pt-5 pb-12 lg:pb-16")}>
        <Breadcrumb trail={[{ href: "/produits", label: t("products") }]} current={name} />
        <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[40px]">
          {name}
        </h1>
        {product.summary && (
          <p className="mt-3 max-w-[620px] text-lg leading-relaxed text-ink-soft">
            {localized(product.summary, locale)}
          </p>
        )}
        {product.configurator && (
          <p className="mt-4 text-[15px] text-ink-soft">
            {t("configurator")}{" "}
            <Link
              href="/sur-mesure"
              className="font-semibold text-brand-purple underline underline-offset-4"
            >
              {t("configuratorLink")}
            </Link>
          </p>
        )}
        <div className="mt-8">
          <ProductOrder
            product={product}
            catalog={catalog}
            phone={contact.phones[0] ?? contact.whatsapp}
            whatsapp={contact.whatsapp}
          />
        </div>
      </div>
      <div className="border-t">
        <StepsAndQuestions questions={questions} />
      </div>
      <ContactBand title={t("bandTitle")} phones={contact.phones} whatsapp={contact.whatsapp} />
    </>
  );
}
