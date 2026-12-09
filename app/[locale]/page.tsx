import { getTranslations, setRequestLocale } from "next-intl/server";
import { LocaleSwitcher } from "@/components/locale-switcher";
import type { Locale } from "@/i18n/routing";

export default async function Home({ params }: PageProps<"/[locale]">) {
  // The layout has already rejected unknown locales.
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Home");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-3xl font-semibold">INK&apos;OLORS</h1>
      <p className="text-ink-soft">{t("tagline")}</p>
      <LocaleSwitcher />
    </main>
  );
}
