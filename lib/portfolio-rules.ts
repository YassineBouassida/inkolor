// Who may appear on the site (docs/BRAND.md, Photos): only work the client agreed to show.

type Visibility = { clientApproved: boolean; archived: boolean };

/**
 * PORTFOLIO_PREVIEW_ALL=1 shows every photo, approved or not, so the design can be reviewed
 * with all of them. It only works in development: a production build always hides unapproved work.
 */
export function previewAllPortfolio(env: { NODE_ENV?: string; PORTFOLIO_PREVIEW_ALL?: string }) {
  return env.NODE_ENV === "development" && env.PORTFOLIO_PREVIEW_ALL === "1";
}

export function isPublicItem(item: Visibility, previewAll = false) {
  return !item.archived && (item.clientApproved || previewAll);
}

// Hero mosaic from docs/LANDING.md: olive-oil boxes (tall), van, gold stickers. Any of them that
// isn't approved is replaced by another public item, featured first.
const heroFiles = [
  "/media/portfolio/packaging-etui-huile-olive.jpg",
  "/media/portfolio/covering-vehicule-utilitaire.jpg",
  "/media/portfolio/stickers-ronds-dorure.jpg",
];

export function pickHeroItems<T extends { file: string; featured: boolean }>(
  items: T[],
  count = 3,
) {
  const preferred = heroFiles
    .map((file) => items.find((item) => item.file === file))
    .filter((item): item is T => item !== undefined);
  const others = [...items]
    .filter((item) => !heroFiles.includes(item.file))
    .sort((a, b) => Number(b.featured) - Number(a.featured));
  return [...preferred, ...others].slice(0, count);
}

/** Distinct client names for "Ils nous font confiance"; the shop's own work doesn't count. */
export function trustedClients(items: { client: string | null }[]) {
  const names = items
    .map((item) => item.client?.trim())
    .filter((name): name is string => !!name && name.toUpperCase() !== "INK'OLORS");
  return [...new Set(names)];
}
