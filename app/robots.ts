import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

// Search engines: the public site only. These pages are also noindex, this keeps crawlers away.

const privatePaths = [
  "/admin",
  "/connexion",
  "/devis/",
  "/panier",
  "/commande",
  "/dev/",
  "/styleguide",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", ...privatePaths, ...privatePaths.map((path) => `/ar${path}`)],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
