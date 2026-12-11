import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { Breadcrumb, ProductCardList } from "@/components/category/category-sections";
import { containerClass, h2Class } from "@/components/home/section";
import type { Localized } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import { getProductsInCategories } from "@/lib/catalog";
import { localized } from "@/lib/localized";
import { getSiteData } from "@/lib/site-data";

// Every product, grouped by category in menu order (docs/PLAN.md P1.8).

export async function generateMetadata({ params }: PageProps<"/[locale]/produits">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Catalogue" });
  return {
    title: { absolute: t("metaTitle") },
    description: t("metaDescription"),
    alternates: {
      canonical: locale === "fr" ? "/produits" : `/${locale}/produits`,
      languages: { fr: "/produits", ar: "/ar/produits" },
    },
  } satisfies Metadata;
}

export default async function ProductsPage({ params }: PageProps<"/[locale]/produits">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Catalogue");
  const { menu } = await getSiteData();
  const definitions = await getProductsInCategories(menu.map((category) => category.slug));
  const bySlug = new Map(definitions.map((product) => [product.slug, product]));

  return (
    <div className={cn(containerClass, "pt-5 pb-16 lg:pb-20")}>
      <Breadcrumb trail={[]} current={t("title")} />
      <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[44px]">
        {t("title")}
      </h1>
      <p className="mt-4 max-w-[620px] text-lg leading-relaxed text-ink-soft">{t("text")}</p>
      {menu.map((category) => (
        <section
          key={category.slug}
          aria-labelledby={`category-${category.slug}`}
          className="mt-12"
        >
          <h2 id={`category-${category.slug}`} className={cn(h2Class, "mb-6")}>
            {localized(category.name, locale)}
          </h2>
          <ProductCardList
            cards={category.products.map((product) => {
              const summary = bySlug.get(product.slug)?.summary as Localized | undefined;
              return {
                key: product.slug,
                href: `/produits/${product.slug}`,
                title: localized(product.name, locale),
                text: summary ? localized(summary, locale) : null,
                icon: null,
              };
            })}
          />
        </section>
      ))}
    </div>
  );
}
