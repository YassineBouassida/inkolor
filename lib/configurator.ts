import { and, asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { configModels, configSizes, type Localized } from "@/db/schema";

// The box configurator's catalogue (seed/configurator.json, edited in the back office later):
// enabled box models with their standard sizes. Cached: code that edits them must call
// revalidateTag("configurator").

export type BoxCatalogModel = {
  id: string;
  name: Localized;
  standard: string;
  boardColors: string[];
  thicknessMm: Record<string, number>;
  limits: { L: [number, number]; W: [number, number]; H: [number, number] };
  sizes: { L: number; W: number; H: number; hint: Localized | null; white: boolean }[];
};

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
      boardColors: options.boardColors ?? ["brun"],
      thicknessMm: options.thicknessMm ?? {},
      limits: options.limits ?? { L: [50, 800], W: [50, 600], H: [20, 800] },
      sizes: sizes
        .filter((size) => size.modelId === model.id)
        .map((size) => ({
          L: size.lengthMm,
          W: size.widthMm,
          H: size.heightMm,
          hint: size.hint,
          white: size.whiteAvailable,
        })),
    };
  });
}
