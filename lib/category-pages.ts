import type { Localized, ProductDefinition } from "@/db/schema";

// Category landing pages (docs/LANDING.md, "Category landing pages"). Copy lives in messages
// under Category.pages.<slug>; this maps each page to its products and portfolio.

export const categoryPages = {
  packaging: {
    productCategories: ["packaging"],
    portfolioCategories: ["packaging", "plv"],
    // One product with several box types: show the types, as in the mockup.
    optionCards: { product: "packaging-sur-mesure", field: "boxType" },
    primaryHref: "/produits/packaging-sur-mesure",
    extraQuestions: ["minimum", "model"],
  },
  "grand-format": {
    productCategories: ["grand-format", "decoration"],
    portfolioCategories: ["grand-format"],
    optionCards: null,
    primaryHref: "#produits",
    extraQuestions: ["installation"],
  },
  etiquettes: {
    productCategories: ["etiquettes"],
    portfolioCategories: ["etiquettes"],
    optionCards: null,
    primaryHref: "/produits/stickers-etiquettes",
    extraQuestions: ["shape"],
  },
  impression: {
    productCategories: ["papeterie", "marketing"],
    portfolioCategories: ["impression"],
    optionCards: null,
    primaryHref: "#produits",
    extraQuestions: ["design"],
  },
} as const;

export type CategorySlug = keyof typeof categoryPages;

type Artwork = {
  bleedMm?: number;
  safeMm?: number;
  minDpi?: number;
  optional?: boolean;
  accept?: string[];
  templateRequired?: boolean;
  cutLineRequiredIf?: unknown;
  scaleAllowed?: string;
};

export type FileRule = {
  name: Localized;
  bleedMm: number | null;
  safeMm: number | null;
  minDpi: number | null;
  cutLine: boolean;
  template: boolean;
  scale: string | null;
};

const defaultAccept = ["pdf", "ai", "eps", "jpg", "png", "tiff"];

/**
 * "Quel fichier dois-je envoyer ?" answered from the products' artwork rules in the seed,
 * so the page never says something the order form doesn't check.
 */
export function fileRules(products: ProductDefinition[]) {
  const accept = new Set<string>();
  let optional = false;
  const rules: FileRule[] = [];
  for (const product of products) {
    const artwork = (product.artwork ?? {}) as Artwork;
    for (const format of artwork.accept ?? defaultAccept) accept.add(format);
    if (artwork.optional) optional = true;
    if (artwork.bleedMm === undefined && artwork.minDpi === undefined) continue;
    rules.push({
      name: product.name,
      bleedMm: artwork.bleedMm ?? null,
      safeMm: artwork.safeMm ?? null,
      minDpi: artwork.minDpi ?? null,
      cutLine: artwork.cutLineRequiredIf !== undefined,
      template: artwork.templateRequired === true,
      scale: artwork.scaleAllowed ?? null,
    });
  }
  return { accept: [...accept].map((format) => format.toUpperCase()), optional, rules };
}
