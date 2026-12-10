import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { PortfolioGallery } from "@/components/home/portfolio-gallery";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/routing";
import { devPagesEnabled } from "@/lib/dev-pages";
import { localized } from "@/lib/localized";
import seedPortfolio from "@/seed/portfolio.json";

// Dev-only page listing the brand tokens from docs/BRAND.md as they render in the app.

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/styleguide">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Styleguide" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

const brandColors = [
  { token: "--brand-purple", className: "bg-brand-purple", hex: "#6C1878", use: "brandPurple" },
  {
    token: "--brand-purple-dark",
    className: "bg-brand-purple-dark",
    hex: "#4A1052",
    use: "brandPurpleDark",
  },
  {
    token: "--brand-purple-mid",
    className: "bg-brand-purple-mid",
    hex: "#8E2F88",
    use: "brandPurpleMid",
  },
  { token: "--brand-magenta", className: "bg-brand-magenta", hex: "#A0409A", use: "brandMagenta" },
  { token: "--brand-pink", className: "bg-brand-pink", hex: "#C9709F", use: "brandPink" },
  { token: "--purple-tint", className: "bg-purple-tint", hex: "#F4EEF5", use: "purpleTint" },
  {
    token: "--on-purple-muted",
    className: "bg-on-purple-muted",
    hex: "#F3E8F2",
    use: "onPurpleMuted",
  },
  { token: "--ink", className: "bg-ink", hex: "#1E1A21", use: "ink" },
  { token: "--ink-soft", className: "bg-ink-soft", hex: "#4B4450", use: "inkSoft" },
  { token: "--ink-muted", className: "bg-ink-muted", hex: "#5C5560", use: "inkMuted" },
  { token: "--paper", className: "bg-paper", hex: "#FAF7F4", use: "paper" },
  { token: "--line", className: "bg-line", hex: "#E7E1E8", use: "line" },
  { token: "--line-strong", className: "bg-line-strong", hex: "#D9D1DB", use: "lineStrong" },
] as const;

const cmykColors = [
  { token: "--cmyk-cyan", className: "bg-cmyk-cyan", hex: "#00A3E0" },
  { token: "--cmyk-magenta", className: "bg-cmyk-magenta", hex: "#E5007E" },
  { token: "--cmyk-yellow", className: "bg-cmyk-yellow", hex: "#FFD100" },
  { token: "--cmyk-key", className: "bg-cmyk-key", hex: "#1E1A21" },
];

const semanticColors = [
  { name: "background", className: "bg-background" },
  { name: "card", className: "bg-card" },
  { name: "primary", className: "bg-primary" },
  { name: "secondary", className: "bg-secondary" },
  { name: "muted", className: "bg-muted" },
  { name: "accent", className: "bg-accent" },
  { name: "destructive", className: "bg-destructive" },
  { name: "border", className: "bg-border" },
  { name: "input", className: "bg-input" },
  { name: "ring", className: "bg-ring" },
];

const radii = [
  { name: "rounded-sm", className: "rounded-sm", px: "6 px" },
  { name: "rounded-md", className: "rounded-md", px: "8 px" },
  { name: "rounded-lg", className: "rounded-lg", px: "10 px" },
  { name: "rounded-xl", className: "rounded-xl", px: "14 px" },
  { name: "rounded-2xl", className: "rounded-2xl", px: "18 px" },
  { name: "rounded-full", className: "rounded-full", px: null },
];

const shadows = [
  { name: "shadow-sm", className: "shadow-sm", use: "sm" },
  { name: "shadow-md", className: "shadow-md", use: "md" },
  { name: "shadow-lg", className: "shadow-lg", use: "lg" },
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// Token names and hex codes stay left-to-right inside Arabic text.
function Code({ children }: { children: React.ReactNode }) {
  return (
    <span dir="ltr" className="font-mono">
      {children}
    </span>
  );
}

export default async function StyleguidePage({ params }: PageProps<"/[locale]/styleguide">) {
  if (!devPagesEnabled()) notFound();
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Styleguide");

  return (
    <main className="mx-auto w-full max-w-6xl space-y-14 px-4 py-12 sm:px-8">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex h-1.5 w-32 overflow-hidden rounded-full" aria-hidden>
            {cmykColors.map((c) => (
              <span key={c.token} className={`flex-1 ${c.className}`} />
            ))}
          </div>
          <LocaleSwitcher />
        </div>
        <p className="text-xs font-semibold tracking-widest text-brand-purple-mid uppercase">
          {t("eyebrow")}
        </p>
        <h1 className="text-4xl font-bold">{t("title")}</h1>
        <p className="max-w-2xl text-ink-soft">{t("intro")}</p>
      </header>

      <Section title={t("logo.title")}>
        <div className="flex flex-wrap items-end gap-6">
          <div className="rounded-xl border bg-white p-4">
            <Image
              src="/brand/logo-inkolors-light.jpg"
              alt={t("logo.altLight")}
              width={180}
              height={180}
            />
          </div>
          <Image
            src="/brand/logo-inkolors-purple.jpg"
            alt={t("logo.altPurple")}
            width={150}
            height={150}
            className="rounded-xl"
          />
        </div>
        <p className="text-sm text-ink-muted">{t("logo.note")}</p>
      </Section>

      <Section title={t("colors.title")}>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brandColors.map((c) => (
            <li key={c.token} className="flex gap-3 rounded-xl border bg-card p-3">
              <span className={`size-14 shrink-0 rounded-lg border ${c.className}`} />
              <div className="min-w-0 text-sm">
                <p className="font-medium">
                  <Code>{c.token}</Code>
                </p>
                <p className="text-ink-muted">
                  <Code>
                    {c.hex} · {c.className}
                  </Code>
                </p>
                <p className="text-ink-soft">{t(`colors.use.${c.use}`)}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-2">
          <h3 className="font-semibold">{t("colors.cmyk")}</h3>
          <ul className="flex flex-wrap gap-3">
            {cmykColors.map((c) => (
              <li key={c.token} className="flex items-center gap-2 text-sm">
                <span className={`size-6 rounded-full ${c.className}`} />
                <Code>
                  {c.token} {c.hex}
                </Code>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section title={t("colors.semantic")}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {semanticColors.map((c) => (
            <li key={c.name} className="space-y-1 text-sm">
              <span className={`block h-12 rounded-lg border ${c.className}`} />
              <Code>{c.name}</Code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("typography.title")}>
        <div className="space-y-3 rounded-xl border bg-card p-6">
          <p className="text-xs text-ink-muted">{t("typography.headingFont")}</p>
          <p className="font-heading text-5xl font-bold">{t("typography.h1")}</p>
          <p className="font-heading text-3xl font-semibold">{t("typography.h2")}</p>
          <p className="font-heading text-xl font-medium">{t("typography.h3")}</p>
          <p className="pt-4 text-xs text-ink-muted">{t("typography.bodyFont")}</p>
          <p className="max-w-prose">{t("typography.body")}</p>
          <p className="max-w-prose font-medium">{t("typography.medium")}</p>
        </div>
      </Section>

      <Section title={t("direction.title")}>
        <p className="max-w-prose text-ink-soft">
          {t.rich("direction.text", { code: (chunks) => <Code>{chunks}</Code> })}
        </p>
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between rounded-lg bg-purple-tint ps-6 pe-3 py-2">
            <span className="border-s-4 border-brand-purple ps-3 font-medium">
              {t("direction.start")}
            </span>
            <span className="text-ink-muted">{t("direction.end")}</span>
          </div>
          <div className="relative h-10 rounded-lg border border-dashed">
            <span className="absolute inset-s-2 top-2 rounded-md bg-cmyk-cyan px-2 text-sm text-white">
              inset-s-2
            </span>
            <span className="absolute inset-e-2 top-2 rounded-md bg-cmyk-magenta px-2 text-sm text-white">
              inset-e-2
            </span>
          </div>
          <Button>
            {t("direction.next")}
            <ArrowRight data-icon="inline-end" className="rtl:rotate-180" />
          </Button>
        </div>
      </Section>

      <Section title={t("radii.title")}>
        <ul className="flex flex-wrap gap-4">
          {radii.map((r) => (
            <li key={r.name} className="space-y-1 text-center text-sm">
              <span
                className={`block size-20 border-2 border-brand-purple bg-purple-tint ${r.className}`}
              />
              <span className="block">
                <Code>{r.name}</Code>
              </span>
              <span className="block text-ink-muted">
                {r.px ? <span dir="ltr">{r.px}</span> : t("radii.pill")}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("shadows.title")}>
        <ul className="flex flex-wrap gap-6">
          {shadows.map((s) => (
            <li key={s.name} className={`w-44 rounded-xl bg-card p-5 text-sm ${s.className}`}>
              <p className="font-medium">
                <Code>{s.name}</Code>
              </p>
              <p className="text-ink-muted">{t(`shadows.${s.use}`)}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("buttons.title")}>
        <div className="flex flex-wrap gap-3">
          <Button>{t("buttons.primary")}</Button>
          <Button variant="secondary">{t("buttons.secondary")}</Button>
          <Button variant="outline">{t("buttons.outline")}</Button>
          <Button variant="ghost">{t("buttons.ghost")}</Button>
          <Button variant="link">{t("buttons.link")}</Button>
          <Button variant="destructive">{t("buttons.destructive")}</Button>
        </div>
      </Section>

      <Section title={t("purple.title")}>
        <div className="rounded-2xl bg-brand-purple p-8 text-white">
          <p className="font-heading text-2xl font-semibold">{t("purple.heading")}</p>
          <p className="mt-2 max-w-prose text-on-purple-muted">{t("purple.text")}</p>
        </div>
      </Section>

      {/* Every seed photo, approved or not: this page is dev-only (404 in production). */}
      <Section title={t("gallery.title")}>
        <p className="text-sm text-ink-muted">{t("gallery.note")}</p>
        <PortfolioGallery
          items={seedPortfolio.items.map((item) => ({
            file: item.file,
            width: item.width,
            height: item.height,
            alt: localized(item.alt, locale),
            title: localized(item.title, locale),
            caption: localized(item.caption, locale),
            category: item.category,
            categoryLabel: localized(
              seedPortfolio.categories.find((c) => c.slug === item.category)?.label ?? {
                fr: item.category,
              },
              locale,
            ),
          }))}
          categories={seedPortfolio.categories.map((c) => ({
            slug: c.slug,
            label: localized(c.label, locale),
          }))}
        />
      </Section>
    </main>
  );
}
