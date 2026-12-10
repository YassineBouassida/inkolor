import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { ContactBand } from "@/components/category/category-sections";
import { PortfolioGallery } from "@/components/home/portfolio-gallery";
import { containerClass, Eyebrow, introClass } from "@/components/home/section";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { localized } from "@/lib/localized";
import { getPortfolio } from "@/lib/portfolio";
import { getSiteData } from "@/lib/site-data";

// /realisations (docs/LANDING.md §5): all public work with filter chips and a full-size view.
// "L'atelier" photos show the workshop, not client jobs: they stay on the home page.
const workshopCategory = "atelier";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/realisations">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Portfolio" });
  return {
    title: { absolute: t("metaTitle") },
    description: t("metaDescription"),
    alternates: {
      canonical: locale === "fr" ? "/realisations" : `/${locale}/realisations`,
      languages: { fr: "/realisations", ar: "/ar/realisations" },
    },
  };
}

export default async function PortfolioPage({ params }: PageProps<"/[locale]/realisations">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Portfolio");
  const [{ contact }, portfolio] = await Promise.all([getSiteData(), getPortfolio()]);

  const categories = portfolio.categories
    .filter((category) => category.slug !== workshopCategory)
    .map((category) => ({ slug: category.slug, label: localized(category.label, locale) }));
  const label = new Map(categories.map((category) => [category.slug, category.label]));
  const items = portfolio.items
    .filter((item) => item.category !== workshopCategory)
    .map((item) => ({
      file: item.file,
      width: item.width,
      height: item.height,
      alt: localized(item.alt, locale),
      title: localized(item.title, locale),
      caption: item.caption ? localized(item.caption, locale) : null,
      category: item.category,
      categoryLabel: label.get(item.category) ?? item.category,
    }));
  const used = categories.filter((category) =>
    items.some((item) => item.category === category.slug),
  );

  return (
    <>
      <section className={cn(containerClass, "pt-5 pb-16 lg:pb-20")}>
        <nav aria-label={t("breadcrumb")} className="mb-8 text-[13px] text-ink-muted">
          <ol className="flex flex-wrap gap-1.5">
            <li>
              <Link href="/" className="underline underline-offset-2 hover:text-brand-purple">
                {t("home")}
              </Link>
              <span aria-hidden> / </span>
            </li>
            <li aria-current="page">{t("title")}</li>
          </ol>
        </nav>
        <Eyebrow>{t("eyebrow")}</Eyebrow>
        <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[44px] lg:text-[48px]">
          {t("title")}
        </h1>
        <p className={cn(introClass, "mb-10")}>{t("text")}</p>
        {items.length > 0 ? (
          <PortfolioGallery items={items} categories={used} />
        ) : (
          <p className="rounded-xl border-[1.5px] border-dashed border-brand-pink px-5 py-8 text-center text-brand-purple">
            {t("empty")}
          </p>
        )}
      </section>
      <ContactBand title={t("bandTitle")} phones={contact.phones} whatsapp={contact.whatsapp} />
    </>
  );
}
