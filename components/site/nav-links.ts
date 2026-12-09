// Header links after "Produits" (docs/LANDING.md §1). Keys are in messages under Layout.nav.
export const navLinks = [
  { key: "surMesure", href: "/sur-mesure", highlight: true },
  { key: "portfolio", href: "/realisations" },
  { key: "packaging", href: "/packaging" },
  { key: "largeFormat", href: "/grand-format" },
  { key: "workshop", href: "/#atelier" },
  { key: "contact", href: "/#contact" },
] as const;

export const quoteHref = "/#contact";

/** Menu data already in the page's language, ready for client components. */
export type NavCategory = {
  slug: string;
  name: string;
  products: { slug: string; name: string }[];
};

export function isCurrent(pathname: string, href: string) {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
