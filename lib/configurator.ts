import { and, asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { configModels, configSettings, configSizes, settings } from "@/db/schema";
import type {
  BoardColor,
  BoxCatalogModel,
  ConfiguratorSettings,
  PrintType,
} from "@/lib/box-config/config";
import type { Face } from "@/lib/box/types";

// The box configurator's catalogue (seed/configurator.json, edited in the back office later):
// enabled box models with their standard sizes and prices, and the configurator's settings.
// Cached: code that edits them must call updateTag / revalidateTag("configurator").

export type { BoxCatalogModel };

export async function getBoxCatalog(): Promise<BoxCatalogModel[]> {
  "use cache";
  cacheTag("configurator");
  cacheLife("days");

  const [models, sizes] = await Promise.all([
    db
      .select()
      .from(configModels)
      .where(and(eq(configModels.type, "box"), eq(configModels.enabled, true)))
      .orderBy(asc(configModels.sortOrder)),
    db
      .select()
      .from(configSizes)
      .where(eq(configSizes.archived, false))
      .orderBy(asc(configSizes.sortOrder)),
  ]);
  return models.map((model) => {
    const options = model.options as Partial<BoxCatalogModel>;
    return {
      id: model.id,
      name: model.name,
      standard: options.standard ?? "",
      boardColors: (options.boardColors ?? ["brun"]) as BoardColor[],
      boardGrades: options.boardGrades ?? [],
      thicknessMm: options.thicknessMm ?? {},
      faces: (options.faces ?? ["front", "back", "left", "right", "top"]) as Face[],
      limits: options.limits ?? { L: [50, 800], W: [50, 600], H: [20, 800] },
      qty: options.qty ?? { step: 1, default: 100, recommended: 100 },
      sizes: sizes
        .filter((size) => size.modelId === model.id)
        .map((size) => ({
          L: size.lengthMm,
          W: size.widthMm,
          H: size.heightMm,
          hint: size.hint,
          white: size.whiteAvailable,
          activities: size.activities,
          priceBrown: size.priceBrownMillimes,
          priceWhite: size.priceWhiteMillimes,
        })),
    };
  });
}

const number = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
const millimes = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

export async function getConfiguratorSettings(): Promise<ConfiguratorSettings> {
  "use cache";
  cacheTag("configurator");
  cacheLife("days");

  const [rows, [vat]] = await Promise.all([
    db.select().from(configSettings),
    db.select().from(settings).where(eq(settings.key, "vatRateBasisPoints")),
  ]);
  const value = new Map(rows.map((row) => [row.key, row.value as unknown]));
  const prices = (value.get("printPrices") ?? {}) as Record<string, unknown>;
  return {
    showPrices: value.get("showPrices") !== false,
    vatBasisPoints: number(vat?.value, 1900),
    smallRunThreshold: number(value.get("smallRunThreshold"), 0),
    plateFreeFromQty: number(value.get("plateFreeFromQty"), Number.MAX_SAFE_INTEGER),
    printPrices: {
      perColourFaceMillimes: millimes(prices.perColourFaceMillimes),
      smallRunPerColourFaceMillimes: millimes(prices.smallRunPerColourFaceMillimes),
      platePerColourFaceMillimes: millimes(prices.platePerColourFaceMillimes),
    },
    activities: (value.get("activities") ?? []) as ConfiguratorSettings["activities"],
    printTypes: (value.get("printTypes") ?? []) as PrintType[],
    infoTexts: (value.get("infoTexts") ?? {}) as ConfiguratorSettings["infoTexts"],
  };
}
