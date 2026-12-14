import { asc } from "drizzle-orm";
import { db } from "@/db";
import { configModels, configSettings, configSizes, type Localized } from "@/db/schema";

// What the Configurateur screen edits (docs/PLAN.md P2.8): every model, on or off, every size,
// archived ones too, and the configurator's settings. Read fresh: this is the back office.

export async function getConfiguratorAdmin() {
  const [models, sizes, settings] = await Promise.all([
    db.select().from(configModels).orderBy(asc(configModels.sortOrder)),
    db
      .select()
      .from(configSizes)
      .orderBy(asc(configSizes.archived), asc(configSizes.sortOrder), asc(configSizes.id)),
    db.select().from(configSettings),
  ]);
  const setting = new Map(settings.map((row) => [row.key, row.value as unknown]));
  return {
    boxes: models
      .filter((model) => model.type === "box")
      .map((model) => ({
        ...model,
        sizes: sizes.filter((size) => size.modelId === model.id),
      })),
    display: models.find((model) => model.type === "display") ?? null,
    activities: (setting.get("activities") ?? []) as { id: string; label: Localized }[],
    showPrices: setting.get("showPrices") !== false,
    printPrices: (setting.get("printPrices") ?? {}) as Record<string, number | null>,
    smallRunThreshold: Number(setting.get("smallRunThreshold") ?? 0),
    plateFreeFromQty: Number(setting.get("plateFreeFromQty") ?? 0),
    infoTexts: (setting.get("infoTexts") ?? {}) as Partial<Record<string, Localized>>,
  };
}
