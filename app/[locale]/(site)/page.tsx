import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContactSection } from "@/components/home/contact-section";
import { Faq } from "@/components/home/faq";
import { Hero } from "@/components/home/hero";
import { PopularProducts } from "@/components/home/popular-products";
import { PortfolioSection } from "@/components/home/portfolio-section";
import { Services } from "@/components/home/services";
import { Steps } from "@/components/home/steps";
import { SurMesureBand } from "@/components/home/sur-mesure-band";
import { TrustedBy } from "@/components/home/trusted-by";
import { Workshop } from "@/components/home/workshop";
import type { Locale } from "@/i18n/routing";
import { jsonLdScript, localBusinessJsonLd } from "@/lib/json-ld";
import { localized } from "@/lib/localized";
import { getPortfolio } from "@/lib/portfolio";
import { pickHeroItems, trustedClients } from "@/lib/portfolio-rules";
import { getSiteData } from "@/lib/site-data";
import { siteUrl } from "@/lib/site-url";

// Home page, docs/LANDING.md. Section order follows the mockup.

const workshopPhoto = "/media/portfolio/atelier-decoupe-numerique.jpg";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Home.meta" });
  return {
    title: { absolute: t("title") },
    description: t("description"),
    alternates: {
      canonical: locale === "fr" ? "/" : `/${locale}`,
      languages: { fr: "/", ar: "/ar" },
    },
  };
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Home.meta");
  const [{ contact, menu }, portfolio] = await Promise.all([getSiteData(), getPortfolio()]);

  const categoryLabel = new Map(
    portfolio.categories.map((category) => [category.slug, localized(category.label, locale)]),
  );
  const describe = (item: (typeof portfolio.items)[number]) => ({
    file: item.file,
    width: item.width,
    height: item.height,
    alt: localized(item.alt, locale),
    title: localized(item.title, locale),
    caption: item.caption ? localized(item.caption, locale) : null,
    category: item.category,
    categoryLabel: categoryLabel.get(item.category) ?? item.category,
  });

  const heroPhotos = pickHeroItems(
    portfolio.items.filter((item) => item.file !== workshopPhoto),
  ).map((item) => {
    const { file, alt, width, height, categoryLabel: label } = describe(item);
    return { file, alt, width, height, label };
  });
  const featured = portfolio.items.filter((item) => item.featured).map(describe);
  const workshop = portfolio.items.find((item) => item.file === workshopPhoto);
  const products = menu.flatMap((category) =>
    category.products.map((product) => ({
      slug: product.slug,
      name: localized(product.name, locale),
    })),
  );

  return (
    <>
      <script
        type="application/ld+json"
        // Safe: jsonLdScript escapes `<`.
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            localBusinessJsonLd({
              contact,
              siteUrl,
              description: t("description"),
              images: featured.map((item) => item.file),
            }),
          ),
        }}
      />
      <Hero photos={heroPhotos} whatsapp={contact.whatsapp} />
      <Services />
      <SurMesureBand />
      <PopularProducts names={new Map(products.map((product) => [product.slug, product.name]))} />
      <PortfolioSection
        items={featured}
        categories={portfolio.categories.map((category) => ({
          slug: category.slug,
          label: localized(category.label, locale),
        }))}
      />
      <Steps />
      <Workshop photo={workshop ? describe(workshop) : null} />
      <TrustedBy clients={trustedClients(portfolio.items)} />
      <Faq />
      <ContactSection contact={contact} products={products} />
    </>
  );
}
