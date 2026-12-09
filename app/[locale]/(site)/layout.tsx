import { getTranslations, setRequestLocale } from "next-intl/server";
import { MobileActionBar } from "@/components/site/mobile-action-bar";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { TopBar } from "@/components/site/top-bar";
import type { Locale } from "@/i18n/routing";
import { localized } from "@/lib/localized";
import { getSiteData } from "@/lib/site-data";

// Public pages: top bar, sticky header, footer and the mobile action bar.

export default async function SiteLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Layout");
  const { contact, menu, year } = await getSiteData();
  const localizedMenu = menu.map((category) => ({
    slug: category.slug,
    name: localized(category.name, locale),
    products: category.products.map((product) => ({
      slug: product.slug,
      name: localized(product.name, locale),
    })),
  }));

  return (
    <>
      <a
        href="#contenu"
        className="sr-only z-50 rounded-lg bg-white px-4 py-3 font-semibold text-brand-purple shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:inset-s-2"
      >
        {t("skipToContent")}
      </a>
      <TopBar contact={contact} />
      <SiteHeader menu={localizedMenu} />
      <main id="contenu" className="flex-1">
        {children}
      </main>
      {/* Keeps the end of the page clear of the mobile action bar. */}
      <div className="pb-14 lg:pb-0">
        <SiteFooter contact={contact} year={year} locale={locale} />
      </div>
      <MobileActionBar contact={contact} />
    </>
  );
}
