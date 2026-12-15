import { ArrowRight, Box, DraftingCompass, Tag } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { portfolioGallery } from "@/components/category/category-page";
import { Breadcrumb } from "@/components/category/category-sections";
import { PortfolioSection } from "@/components/home/portfolio-section";
import {
  Chip,
  containerClass,
  Eyebrow,
  h2Class,
  introClass,
  sectionClass,
} from "@/components/home/section";
import { ProductOrder } from "@/components/product-form/product-order";
import { BoxDrawing, DisplayDrawing, ProjectDrawing } from "@/components/sur-mesure/illustrations";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getFormCatalog, getProduct } from "@/lib/catalog";
import { getPortfolio } from "@/lib/portfolio";
import { formatPhone, telHref, whatsappHref } from "@/lib/shop";
import { getSiteData } from "@/lib/site-data";

// docs/SUR-MESURE.md §1, mockup docs/design/sur-mesure.png. The chooser leads to the box and
// display configurators; any other project goes through the custom-job form below.

const projectProduct = "projet-sur-mesure";

export async function generateMetadata({ params }: PageProps<"/[locale]/sur-mesure">) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "SurMesure" });
  return {
    title: { absolute: t("metaTitle") },
    description: t("metaDescription"),
    alternates: {
      canonical: locale === "fr" ? "/sur-mesure" : `/${locale}/sur-mesure`,
      languages: { fr: "/sur-mesure", ar: "/ar/sur-mesure" },
    },
  } satisfies Metadata;
}

export default async function SurMesurePage({ params }: PageProps<"/[locale]/sur-mesure">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("SurMesure");
  const [{ contact }, portfolio, project, catalog] = await Promise.all([
    getSiteData(),
    getPortfolio(),
    getProduct(projectProduct),
    getFormCatalog(),
  ]);
  // The custom-job form: for every project the configurators don't cover.
  if (!project) notFound();
  const { gallery, categories } = portfolioGallery(portfolio, ["packaging", "plv"], locale);
  const [first, second = first] = contact.phones;

  const steps = ["needs", "design", "proof", "production"] as const;
  const stepColors = [
    "bg-cmyk-cyan text-white",
    "bg-cmyk-magenta text-white",
    "bg-cmyk-yellow text-ink",
    "bg-cmyk-key text-white",
  ];
  const cards = [
    { key: "boxes", Drawing: BoxDrawing, href: "/sur-mesure/boites" },
    { key: "display", Drawing: DisplayDrawing, href: "/sur-mesure/presentoir" },
    { key: "other", Drawing: ProjectDrawing, href: "#projet" },
  ] as const;
  const features = [
    { key: "preview", Icon: Box },
    { key: "dieline", Icon: DraftingCompass },
    { key: "price", Icon: Tag },
  ] as const;
  const strong = (chunks: React.ReactNode) => <strong className="font-semibold">{chunks}</strong>;

  return (
    <>
      {/* Hero */}
      <section className="border-b">
        <div className={cn(containerClass, "pt-5 pb-14 lg:pb-16")}>
          <Breadcrumb trail={[]} current={t("name")} />
          <div className="flex flex-wrap items-center gap-12">
            <div className="min-w-0 flex-[1_1_460px]">
              <Eyebrow>{t("eyebrow")}</Eyebrow>
              <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[44px] lg:text-[48px]">
                {t("title")}
              </h1>
              <p className="mt-5 max-w-[540px] text-lg leading-relaxed text-ink-soft">
                {t("line")}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild className="h-[52px] px-6 text-base font-semibold">
                  <a href="#configurateurs">{t("primary")}</a>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-[52px] border-2 border-brand-purple bg-white px-[22px] text-base font-semibold text-brand-purple hover:bg-purple-tint hover:text-brand-purple"
                >
                  <a href="#projet">{t("secondary")}</a>
                </Button>
              </div>
            </div>
            {gallery.length > 0 && (
              <div
                className={cn(
                  "grid h-[300px] min-w-0 flex-[1_1_420px] gap-3 sm:h-[440px]",
                  gallery.length > 1 && "grid-cols-2",
                  gallery.length > 2 && "grid-rows-2",
                )}
              >
                {gallery.slice(0, 3).map((photo, index) => (
                  <div
                    key={photo.file}
                    className={cn(
                      "relative overflow-hidden rounded-2xl",
                      index === 0 && gallery.length > 2 && "row-span-2",
                    )}
                  >
                    <Image
                      src={photo.file}
                      alt={photo.alt}
                      fill
                      priority={index === 0}
                      sizes="(min-width: 1024px) 280px, 50vw"
                      className="object-cover"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className={cn(containerClass, sectionClass)}>
        <h2 className={cn(h2Class, "mb-8")}>{t("steps.title")}</h2>
        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((key, index) => (
            <li key={key} className="flex gap-4">
              <span
                aria-hidden
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-full font-heading text-lg font-bold",
                  stepColors[index],
                )}
              >
                {index + 1}
              </span>
              <div>
                <h3 className="text-base font-semibold">{t(`steps.items.${key}.title`)}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">
                  {t(`steps.items.${key}.text`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Chooser */}
      <section id="configurateurs" className="scroll-mt-28 border-y bg-paper">
        <div className={cn(containerClass, sectionClass)}>
          <Eyebrow>{t("chooser.eyebrow")}</Eyebrow>
          <h2 className={h2Class}>{t("chooser.title")}</h2>
          <p className={cn(introClass, "mb-9")}>{t("chooser.text")}</p>
          <ul className="grid gap-4 md:grid-cols-3">
            {cards.map(({ key, Drawing, href }) => {
              const className =
                "flex h-full flex-col overflow-hidden rounded-xl border bg-white text-ink transition-shadow hover:shadow-lg";
              const content = (
                <>
                  <div className="flex h-44 items-center justify-center bg-purple-tint">
                    <Drawing />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      <Chip className="tracking-wider uppercase">{t(`chooser.${key}.tag`)}</Chip>
                    </div>
                    <h3 className="text-lg font-semibold">{t(`chooser.${key}.title`)}</h3>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">
                      {t(`chooser.${key}.text`)}
                    </p>
                    <span className="mt-auto inline-flex items-center gap-1 pt-4 text-[15px] font-semibold text-brand-purple">
                      {t(`chooser.${key}.cta`)}
                      <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                    </span>
                  </div>
                </>
              );
              return (
                <li key={key}>
                  {/* The configurators are pages of their own; "Un autre projet" is the form below. */}
                  {href.startsWith("#") ? (
                    <a href={href} className={className}>
                      {content}
                    </a>
                  ) : (
                    <Link href={href} className={className}>
                      {content}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-8 text-[13px] font-semibold tracking-widest text-brand-purple-mid uppercase">
            {t("chooser.featuresLabel")}
          </p>
          <ul className="mt-3 grid gap-4 text-[15px] text-ink-soft md:grid-cols-3">
            {features.map(({ key, Icon }) => (
              <li key={key} className="flex items-start gap-2.5">
                <Icon className="mt-0.5 size-5 shrink-0 text-brand-purple" aria-hidden />
                <span>{t.rich(`chooser.features.${key}`, { strong })}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Custom-job form */}
      <section id="projet" className={cn(containerClass, sectionClass)}>
        <h2 className={h2Class}>{t("project.title")}</h2>
        <p className={cn(introClass, "mb-8")}>{t("project.text")}</p>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          <ProductOrder product={project.product} catalog={catalog} compact />
          <aside className="space-y-4 lg:sticky lg:top-28">
            <div className="rounded-2xl bg-brand-purple p-6 text-white">
              <h3 className="text-xl font-bold">{t("talk.title")}</h3>
              <p className="mt-2 text-[15px] text-on-purple-muted">
                {t.rich("talk.text", {
                  phone1: formatPhone(first),
                  phone2: formatPhone(second),
                  tel1: (chunks) => (
                    <a
                      href={telHref(first)}
                      dir="ltr"
                      className="font-semibold text-white underline"
                    >
                      {chunks}
                    </a>
                  ),
                  tel2: (chunks) => (
                    <a
                      href={telHref(second)}
                      dir="ltr"
                      className="font-semibold text-white underline"
                    >
                      {chunks}
                    </a>
                  ),
                })}
              </p>
              <Button
                asChild
                className="mt-4 h-11 bg-white px-5 font-semibold text-brand-purple hover:bg-purple-tint"
              >
                <a href={whatsappHref(contact.whatsapp)}>{t("talk.whatsapp")}</a>
              </Button>
            </div>
            <div className="rounded-2xl border bg-white p-6">
              <h3 className="text-lg font-semibold">{t("next.title")}</h3>
              <ol className="mt-3 list-decimal space-y-2 ps-5 text-[15px] text-ink-soft">
                <li>{t("next.reference")}</li>
                <li>{t("next.call")}</li>
                <li>{t("next.quote")}</li>
              </ol>
            </div>
          </aside>
        </div>
      </section>

      <PortfolioSection items={gallery} categories={categories} title={t("inspiration")} />
    </>
  );
}
