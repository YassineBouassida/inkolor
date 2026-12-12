import type { MetadataRoute } from "next";
import { localizedPath } from "@/lib/auth-paths";
import { getProductSlugs } from "@/lib/catalog";
import { siteUrl } from "@/lib/site-url";

// Every public page, in French (no prefix) and Arabic (/ar), each listing the other as its
// alternate (docs/LANDING.md, SEO). Back office, login, quote links and dev pages stay out.

const pages = [
  "/",
  "/produits",
  "/packaging",
  "/grand-format",
  "/etiquettes",
  "/impression",
  "/sur-mesure",
  "/realisations",
  "/mentions-legales",
  "/confidentialite",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = (await getProductSlugs()).map((slug) => `/produits/${slug}`);
  const url = (locale: "fr" | "ar", path: string) =>
    `${siteUrl}${localizedPath(locale, path === "/" && locale !== "fr" ? "" : path)}`;
  return [...pages, ...products].flatMap((path) => {
    const languages = { fr: url("fr", path), ar: url("ar", path) };
    return (["fr", "ar"] as const).map((locale) => ({
      url: url(locale, path),
      alternates: { languages },
      changeFrequency: path.startsWith("/produits/") ? "monthly" : "weekly",
      priority: path === "/" ? 1 : path === "/sur-mesure" || path === "/produits" ? 0.9 : 0.7,
    }));
  });
}
