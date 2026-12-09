import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Locale } from "@/i18n/routing";

// Placeholder until the home page sections are built (P1.2).

export default async function Home({ params }: PageProps<"/[locale]">) {
  // The layout has already rejected unknown locales.
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Home");

  return (
    <section className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-3xl font-semibold">INK&apos;OLORS</h1>
      <p className="text-ink-soft">{t("tagline")}</p>
    </section>
  );
}
