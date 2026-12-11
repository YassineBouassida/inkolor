import { ArrowRight, Archive, CircleHelp, Gift, Milk, Package, ShoppingBag } from "lucide-react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import {
  Chip,
  containerClass,
  Eyebrow,
  h2Class,
  introClass,
  sectionClass,
} from "@/components/home/section";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { CategorySlug, FileRule } from "@/lib/category-pages";
import { formatPhone, phoneInText, telHref, whatsappHref } from "@/lib/shop";
import { quoteHref } from "@/components/site/nav-links";

// Sections of a category landing page (docs/LANDING.md). Text comes from Category.pages.<slug>.
// The product pages reuse them.

/** "Accueil / … / current page", above a page's H1. */
export async function Breadcrumb({
  trail,
  current,
}: {
  trail: { href: string; label: string }[];
  current: string;
}) {
  const t = await getTranslations("Category");

  return (
    <nav aria-label={t("breadcrumb")} className="mb-8 text-[13px] text-ink-muted">
      <ol className="flex flex-wrap gap-1.5">
        {[{ href: "/", label: t("home") }, ...trail].map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="underline underline-offset-2 hover:text-brand-purple">
              {link.label}
            </Link>
            <span aria-hidden> / </span>
          </li>
        ))}
        <li aria-current="page">{current}</li>
      </ol>
    </nav>
  );
}

export async function CategoryHero({
  slug,
  primaryHref,
  whatsapp,
  photos,
}: {
  slug: CategorySlug;
  primaryHref: string;
  whatsapp: string;
  photos: { file: string; alt: string }[];
}) {
  const t = await getTranslations("Category");
  const page = (key: "name" | "eyebrow" | "title" | "line" | "primary") =>
    t(`pages.${slug}.${key}`);
  const chips = (["a", "b", "c"] as const).map((key) => t(`pages.${slug}.chips.${key}`));

  return (
    <section className="border-b">
      <div className={cn(containerClass, "pt-5 pb-14 lg:pb-16")}>
        <Breadcrumb trail={[]} current={page("name")} />
        <div className="flex flex-wrap items-center gap-12">
          <div className="min-w-0 flex-[1_1_460px]">
            <Eyebrow>{page("eyebrow")}</Eyebrow>
            <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[44px] lg:text-[48px]">
              {page("title")}
            </h1>
            <p className="mt-5 max-w-[540px] text-lg leading-relaxed text-ink-soft">
              {page("line")}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild className="h-[52px] px-6 text-base font-semibold">
                <Link href={primaryHref}>{page("primary")}</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-[52px] border-2 border-brand-purple bg-white px-[22px] text-base font-semibold text-brand-purple hover:bg-purple-tint hover:text-brand-purple"
              >
                <a href={whatsappHref(whatsapp)}>
                  {t("whatsapp", { phone: phoneInText(whatsapp) })}
                </a>
              </Button>
            </div>
            <ul className="mt-7 flex flex-wrap gap-2">
              {chips.map((chip) => (
                <li key={chip}>
                  <Chip className="font-medium text-ink-soft">{chip}</Chip>
                </li>
              ))}
            </ul>
          </div>
          {photos.length > 0 && (
            <div
              className={cn(
                "grid h-[300px] min-w-0 flex-[1_1_420px] gap-3 sm:h-[440px]",
                photos.length > 1 && "grid-cols-[3fr_2fr]",
              )}
            >
              {photos.map((photo, index) => (
                <div key={photo.file} className="relative overflow-hidden rounded-2xl">
                  <Image
                    src={photo.file}
                    alt={photo.alt}
                    fill
                    priority={index === 0}
                    sizes="(min-width: 1024px) 340px, 60vw"
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const optionIcons: Record<string, typeof Package> = {
  etui: Milk,
  "boite-pliante": Package,
  "boite-poignee": ShoppingBag,
  coffret: Gift,
  autre: CircleHelp,
};

export type CategoryCard = {
  key: string;
  href: string;
  title: string;
  text: string | null;
  icon: string | null;
};

export async function CategoryProducts({
  slug,
  cards,
}: {
  slug: CategorySlug;
  cards: CategoryCard[];
}) {
  const t = await getTranslations("Category");

  return (
    <section id="produits" className={cn(containerClass, sectionClass)}>
      <h2 className={h2Class}>{t(`pages.${slug}.productsTitle`)}</h2>
      <p className={cn(introClass, "mb-9")}>{t(`pages.${slug}.productsText`)}</p>
      <ProductCardList cards={cards} />
    </section>
  );
}

/** Product cards ("Sur devis", "Voir le produit"), used by category pages and /produits. */
export async function ProductCardList({ cards }: { cards: CategoryCard[] }) {
  const t = await getTranslations("Category");

  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon ? (optionIcons[card.icon] ?? Archive) : null;
        return (
          <li key={card.key}>
            <Link
              href={card.href}
              className="flex h-full flex-col rounded-xl border bg-white p-4 text-ink transition-shadow hover:shadow-lg sm:p-6"
            >
              {Icon && (
                <Icon className="mb-4 size-9 text-brand-purple" strokeWidth={1.5} aria-hidden />
              )}
              <h3 className="text-base font-semibold sm:text-[17px]">{card.title}</h3>
              {card.text && (
                <p className="mt-1.5 text-sm leading-normal text-ink-soft">{card.text}</p>
              )}
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                <Chip>{t("onQuote")}</Chip>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-purple">
                  {t("productsLink")}
                  <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Shared steps (same text as the home page) next to the category's questions. */
export async function StepsAndQuestions({
  questions,
}: {
  questions: { key: string; q: string; a: React.ReactNode }[];
}) {
  const t = await getTranslations("Category");
  const steps = await getTranslations("Home.steps");
  const stepColors = [
    "bg-cmyk-cyan text-white",
    "bg-cmyk-magenta text-white",
    "bg-cmyk-yellow text-ink",
    "bg-cmyk-key text-white",
  ];
  const stepKeys = ["configure", "file", "proof", "receive"] as const;

  return (
    <section className={cn(containerClass, sectionClass, "grid gap-12 lg:grid-cols-2")}>
      <div>
        <h2 className={cn(h2Class, "mb-7")}>{t("stepsTitle")}</h2>
        <ol className="space-y-6">
          {stepKeys.map((key, index) => (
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
                <h3 className="text-base font-semibold">{steps(`items.${key}.title`)}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">
                  {steps(`items.${key}.text`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <h2 className={cn(h2Class, "mb-4")}>{t("faqTitle")}</h2>
        {questions.map((question) => (
          <details key={question.key} className="group border-b py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold [&::-webkit-details-marker]:hidden">
              {question.q}
              <span
                aria-hidden
                className="text-xl text-brand-magenta transition-transform group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <div className="mt-3 space-y-2 text-[15px] leading-relaxed text-ink-soft">
              {question.a}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

/** The answer to "Quel fichier dois-je envoyer ?", built from the products' artwork rules. */
export async function FileRulesAnswer({
  accept,
  optional,
  rules,
}: {
  accept: string[];
  optional: boolean;
  rules: (FileRule & { productName: string })[];
}) {
  const t = await getTranslations("Category.faq.files");
  const notes = [
    ...rules
      .filter((rule) => rule.template)
      .map((rule) => t("template", { product: rule.productName })),
    ...rules
      .filter((rule) => rule.scale)
      .map((rule) => t("scale", { product: rule.productName, scale: rule.scale ?? "" })),
  ];

  return (
    <>
      <p>{t("formats", { formats: accept.join(", ") })}</p>
      {optional && <p>{t("optional")}</p>}
      {rules.length > 0 && (
        <ul className="list-disc space-y-1 ps-5">
          {rules.map((rule) => (
            <li key={rule.productName}>
              {rule.safeMm === null
                ? t("ruleNoSafe", {
                    product: rule.productName,
                    bleed: rule.bleedMm ?? 0,
                    dpi: rule.minDpi ?? 0,
                  })
                : t("rule", {
                    product: rule.productName,
                    bleed: rule.bleedMm ?? 0,
                    safe: rule.safeMm,
                    dpi: rule.minDpi ?? 0,
                  })}
            </li>
          ))}
        </ul>
      )}
      {rules.some((rule) => rule.cutLine) && <p>{t("cutLine")}</p>}
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </>
  );
}

/** Purple band with the phones, the quote button and WhatsApp, at the end of a page. */
export async function ContactBand({
  title,
  phones,
  whatsapp,
}: {
  title: string;
  phones: string[];
  whatsapp: string;
}) {
  const t = await getTranslations("Category");
  const [first, second = first] = phones;

  return (
    <section className="bg-brand-purple text-white">
      <div
        className={cn(containerClass, "flex flex-wrap items-center justify-between gap-6 py-12")}
      >
        <div>
          <h2 className="text-[26px] leading-tight font-bold lg:text-[30px]">{title}</h2>
          <p className="mt-2 text-[17px] text-on-purple-muted">
            {t.rich("band.text", {
              phone1: formatPhone(first),
              phone2: formatPhone(second),
              tel1: (chunks) => (
                <a
                  href={telHref(first)}
                  dir="ltr"
                  className="font-semibold text-white underline underline-offset-4"
                >
                  {chunks}
                </a>
              ),
              tel2: (chunks) => (
                <a
                  href={telHref(second)}
                  dir="ltr"
                  className="font-semibold text-white underline underline-offset-4"
                >
                  {chunks}
                </a>
              ),
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Button
            asChild
            className="h-12 bg-white px-6 text-base font-semibold text-brand-purple hover:bg-purple-tint"
          >
            <Link href={quoteHref}>{t("quote")}</Link>
          </Button>
          <a href={whatsappHref(whatsapp)} className="font-semibold underline underline-offset-4">
            {t("whatsapp", { phone: phoneInText(whatsapp) })}
          </a>
        </div>
      </div>
    </section>
  );
}
