import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PortfolioSection } from "@/components/home/portfolio-section";
import type { Localized } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import { getProductsInCategories } from "@/lib/catalog";
import { categoryPages, fileRules, type CategorySlug } from "@/lib/category-pages";
import { localized } from "@/lib/localized";
import { getPortfolio } from "@/lib/portfolio";
import { getSiteData } from "@/lib/site-data";
import {
  CategoryHero,
  CategoryProducts,
  ContactBand,
  FileRulesAnswer,
  StepsAndQuestions,
  type CategoryCard,
} from "./category-sections";

// Template of /packaging, /grand-format, /etiquettes and /impression (docs/LANDING.md, Category
// landing pages). Each has its own route folder rather than one /[category] route: with cache
// components, an unknown slug there started streaming with status 200 before turning into
// "Page introuvable", and `dynamicParams = false` isn't allowed. Unknown paths now reach the
// [...rest] catch-all, which answers a real 404.

/** Public portfolio items of some categories, featured first, ready for the gallery. */
export function portfolioGallery(
  portfolio: Awaited<ReturnType<typeof getPortfolio>>,
  categories: readonly string[],
  locale: string,
) {
  const categoryLabel = new Map(
    portfolio.categories.map((c) => [c.slug, localized(c.label, locale)]),
  );
  const gallery = portfolio.items
    .filter((item) => categories.includes(item.category))
    .sort((a, b) => Number(b.featured) - Number(a.featured))
    .map((item) => ({
      file: item.file,
      width: item.width,
      height: item.height,
      alt: localized(item.alt, locale),
      title: localized(item.title, locale),
      caption: item.caption ? localized(item.caption, locale) : null,
      category: item.category,
      categoryLabel: categoryLabel.get(item.category) ?? item.category,
    }));
  return {
    gallery,
    categories: [...categoryLabel].map(([slug, label]) => ({ slug, label })),
  };
}

export async function categoryMetadata(slug: CategorySlug, locale: string): Promise<Metadata> {
  const t = await getTranslations({ locale: locale as Locale, namespace: "Category" });
  const path = `/${slug}`;
  return {
    title: { absolute: `${t(`pages.${slug}.title`)} | INK'OLORS` },
    description: t(`pages.${slug}.line`),
    alternates: {
      canonical: locale === "fr" ? path : `/${locale}${path}`,
      languages: { fr: path, ar: `/ar${path}` },
    },
  };
}

export async function CategoryPage({ slug, locale }: { slug: CategorySlug; locale: string }) {
  setRequestLocale(locale as Locale);
  const config = categoryPages[slug];
  const t = await getTranslations("Category");

  const [{ contact }, portfolio, products] = await Promise.all([
    getSiteData(),
    getPortfolio(),
    getProductsInCategories(config.productCategories),
  ]);

  // Cards: the packaging page shows its product's box types, the others their products.
  let cards: CategoryCard[];
  if (config.optionCards) {
    const { product: productSlug, field: fieldKey } = config.optionCards;
    const product = products.find((p) => p.slug === productSlug);
    const fields = (product?.fields ?? []) as {
      key: string;
      options?: { value: string; label: Localized }[];
    }[];
    const options = fields.find((field) => field.key === fieldKey)?.options ?? [];
    cards = options.map((option) => ({
      key: option.value,
      href: `/produits/${productSlug}`,
      title: localized(option.label, locale),
      text: null,
      icon: option.value,
    }));
  } else {
    cards = products.map((product) => ({
      key: product.slug,
      href: `/produits/${product.slug}`,
      title: localized(product.name, locale),
      text: product.summary ? localized(product.summary as Localized, locale) : null,
      icon: null,
    }));
  }

  const { gallery, categories } = portfolioGallery(portfolio, config.portfolioCategories, locale);

  const files = fileRules(products);
  const questions = [
    {
      key: "files",
      q: t("faq.files.q"),
      a: (
        <FileRulesAnswer
          accept={files.accept}
          optional={files.optional}
          rules={files.rules.map((rule) => ({
            ...rule,
            productName: localized(rule.name, locale),
          }))}
        />
      ),
    },
    ...config.extraQuestions.map((key) => ({
      key,
      q: t(`faq.${key}.q`),
      a: <p>{t(`faq.${key}.a`)}</p>,
    })),
    { key: "delays", q: t("faq.delays.q"), a: <p>{t("faq.delays.a")}</p> },
  ];

  return (
    <>
      <CategoryHero
        slug={slug}
        primaryHref={config.primaryHref}
        whatsapp={contact.whatsapp}
        photos={gallery.slice(0, 2).map(({ file, alt }) => ({ file, alt }))}
      />
      <CategoryProducts slug={slug} cards={cards} />
      <PortfolioSection
        items={gallery}
        categories={categories}
        title={t(`pages.${slug}.portfolioTitle`)}
      />
      <StepsAndQuestions questions={questions} />
      <ContactBand
        title={t(`pages.${slug}.bandTitle`)}
        phones={contact.phones}
        whatsapp={contact.whatsapp}
      />
    </>
  );
}
