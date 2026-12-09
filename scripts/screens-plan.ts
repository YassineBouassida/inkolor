// Which screenshots `pnpm screens` takes. Kept apart from the browser code so it can be tested.

export const screenWidths = [1440, 390] as const;
export const screenLocales = ["fr", "ar"] as const;

export type Shot = { url: string; file: string; locale: string; width: number; height: number };

/** "/" → "home", "/admin/devis" → "admin-devis", "/produits?x=1" → "produits-x-1". */
export function routeSlug(route: string) {
  return route.replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9]+/gi, "-") || "home";
}

/** The page in each locale: French without prefix, Arabic under /ar. */
export function localizedRoute(route: string, locale: string) {
  const path = route.startsWith("/") ? route : `/${route}`;
  if (locale === "fr") return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

export function screenshotPlan(routes: string[], baseUrl: string, outDir = ".screens"): Shot[] {
  return routes.flatMap((route) =>
    screenLocales.flatMap((locale) =>
      screenWidths.map((width) => ({
        url: new URL(localizedRoute(route, locale), baseUrl).toString(),
        file: `${outDir}/${routeSlug(route)}-${locale}-${width}.png`,
        locale,
        width,
        height: width > 500 ? 900 : 844,
      })),
    ),
  );
}
