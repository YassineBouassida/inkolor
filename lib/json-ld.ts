import type { ShopContact } from "./shop";

// schema.org data for search engines (docs/LANDING.md, SEO). `PrintShop` isn't a schema.org type.
export function localBusinessJsonLd({
  contact,
  siteUrl,
  description,
  images,
}: {
  contact: ShopContact;
  siteUrl: string;
  description: string;
  images: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: "INK'OLORS",
    description,
    url: siteUrl,
    logo: `${siteUrl}/brand/logo-inkolors-light.jpg`,
    image: images.map((path) => `${siteUrl}${path}`),
    telephone: contact.phones,
    ...(contact.email ? { email: contact.email } : {}),
    address: {
      "@type": "PostalAddress",
      ...(contact.street ? { streetAddress: contact.street } : {}),
      addressLocality: contact.city.fr,
      postalCode: contact.postalCode,
      addressCountry: contact.country,
    },
    sameAs: Object.values(contact.social),
  };
}

/** JSON for a <script type="application/ld+json">: `<` escaped so text can't close the tag. */
export function jsonLdScript(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
