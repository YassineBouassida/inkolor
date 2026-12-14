import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { BoxConfigurator } from "@/components/box-configurator/box-configurator";
import { Breadcrumb } from "@/components/category/category-sections";
import { ConfiguratorUnavailable } from "@/components/configurator/unavailable";
import { containerClass, Eyebrow } from "@/components/home/section";
import type { Locale } from "@/i18n/routing";
import { decodeConfig } from "@/lib/box-config/config";
import { boxModels } from "@/lib/box/models";
import { getBoxCatalog, getConfiguratorSettings } from "@/lib/configurator";
import { getSiteData } from "@/lib/site-data";

// The box configurator (docs/SUR-MESURE.md §3, docs/PLAN.md P2.5). The configuration comes from
// `?c=` (a shared link) or the first model's defaults. Not indexed, and not linked from
// /sur-mesure, until the shop validates the models on real cuts (P2.9).

export async function generateMetadata({ params }: PageProps<"/[locale]/sur-mesure/boites">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "BoxConfigurator" });
  return {
    title: { absolute: t("metaTitle") },
    description: t("metaDescription"),
    robots: { index: false, follow: false },
    alternates: {
      canonical: locale === "fr" ? "/sur-mesure/boites" : `/${locale}/sur-mesure/boites`,
      languages: { fr: "/sur-mesure/boites", ar: "/ar/sur-mesure/boites" },
    },
  } satisfies Metadata;
}

export default async function BoxConfiguratorPage({
  params,
  searchParams,
}: PageProps<"/[locale]/sur-mesure/boites">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("BoxConfigurator");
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
  searchParams: PageProps<"/[locale]/sur-mesure/boites">["searchParams"];
}) {
  const [query, catalog, settings, { contact }] = await Promise.all([
    searchParams,
    getBoxCatalog(),
    getConfiguratorSettings(),
    getSiteData(),
  ]);
  // Models with a geometry in code and at least one size.
  const models = catalog.filter((model) => boxModels[model.id] && model.sizes.length > 0);
  if (models.length === 0) return <ConfiguratorUnavailable />;
  const initial = decodeConfig(
    typeof query.c === "string" ? query.c : null,
    models,
    settings.printTypes,
  );

  return (
    <BoxConfigurator
      models={models}
      settings={settings}
      initial={initial}
      whatsapp={contact.whatsapp}
    />
  );
}
