import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { Breadcrumb } from "@/components/category/category-sections";
import { ConfiguratorUnavailable } from "@/components/configurator/unavailable";
import { DisplayConfigurator } from "@/components/display-configurator/display-configurator";
import { containerClass, Eyebrow } from "@/components/home/section";
import type { Locale } from "@/i18n/routing";
import { getDisplayCatalog } from "@/lib/configurator";
import { decodeDisplay } from "@/lib/display/config";
import { getSiteData } from "@/lib/site-data";

// The floor display configurator (docs/SUR-MESURE.md §4, docs/PLAN.md P2.6). The configuration
// comes from `?c=` (a shared link) or the catalogue's defaults. Not indexed, and not linked from
// /sur-mesure, until the shop validates it (P2.9).

export async function generateMetadata({ params }: PageProps<"/[locale]/sur-mesure/presentoir">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "DisplayConfigurator" });
  return {
    title: { absolute: t("metaTitle") },
    description: t("metaDescription"),
    robots: { index: false, follow: false },
    alternates: {
      canonical: locale === "fr" ? "/sur-mesure/presentoir" : `/${locale}/sur-mesure/presentoir`,
      languages: { fr: "/sur-mesure/presentoir", ar: "/ar/sur-mesure/presentoir" },
    },
  } satisfies Metadata;
}

export default async function DisplayConfiguratorPage({
  params,
  searchParams,
}: PageProps<"/[locale]/sur-mesure/presentoir">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("DisplayConfigurator");
  const ts = await getTranslations("SurMesure");

  return (
    <div className={cn(containerClass, "pt-5 pb-16")}>
      <Breadcrumb trail={[{ href: "/sur-mesure", label: ts("name") }]} current={t("breadcrumb")} />
      <Eyebrow>{t("eyebrow")}</Eyebrow>
      <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em] sm:text-[38px]">
        {t("title")}
      </h1>
      <p className="mt-2 max-w-[640px] text-base text-ink-soft sm:text-lg">{t("line")}</p>
      <div className="mt-6">
        <Suspense fallback={<div className="h-[70vh] animate-pulse rounded-2xl border bg-paper" />}>
          <Configurator searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Configurator({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/sur-mesure/presentoir">["searchParams"];
}) {
  const [query, catalog, { contact }] = await Promise.all([
    searchParams,
    getDisplayCatalog(),
    getSiteData(),
  ]);
  if (!catalog) return <ConfiguratorUnavailable />;
  const initial = decodeDisplay(typeof query.c === "string" ? query.c : null, catalog);

  return <DisplayConfigurator catalog={catalog} initial={initial} whatsapp={contact.whatsapp} />;
}
