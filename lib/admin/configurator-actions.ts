"use server";

import { and, eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { configModels, configSettings, configSizes } from "@/db/schema";
import { isDuplicateKey } from "@/lib/quotes/create";
import { logAction } from "./audit";
import {
  limitsErrors,
  priceInput,
  quantitiesErrors,
  rangesErrors,
  sizeErrors,
  type Limits,
} from "./configurator-rules";
import { backOfficeAction } from "./guard";
import { bt } from "./i18n";

// Configurateur (docs/PLAN.md P2.8), admin only: models on or off, their quantities and limits,
// standard sizes and their prices, the print prices, the floor display's ranges and the info
// texts. Every change is logged, refreshes the configurators (cache tag "configurator") and is
// kept by `pnpm db:seed` (options_edited_at, edited_at). A model's options make a new version:
// requests keep the one they were made with.

export type ConfiguratorResult = { ok: true } | { ok: false; errors: string[] };

const failed = (): ConfiguratorResult => ({ ok: false, errors: [bt("saveFailed")] });
const dims = { L: "Longueur", W: "Largeur", H: "Hauteur" } as const;

async function done(userId: string, action: string, data: Record<string, unknown>) {
  await logAction({
    userId,
    action,
    entityType: "configurator",
    entityId: String(data.model ?? "settings"),
    data,
  });
  updateTag("configurator");
  return { ok: true } as const;
}

export async function setModelEnabled(id: string, enabled: boolean): Promise<ConfiguratorResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const [result] = await db
    .update(configModels)
    .set({ enabled: enabled === true })
    .where(eq(configModels.id, String(id)));
  if (result.affectedRows === 0) return failed();
  return done(user.id, enabled ? "model_enabled" : "model_disabled", { model: id });
}

/** Merges `change` into a model's options, as a new version. */
async function saveOptions(userId: string, id: string, change: Record<string, unknown>) {
  const [model] = await db.select().from(configModels).where(eq(configModels.id, id));
  if (!model) return failed();
  const version = model.version + 1;
  await db
    .update(configModels)
    .set({ options: { ...model.options, ...change }, version, optionsEditedAt: new Date() })
    .where(eq(configModels.id, id));
  return done(userId, "options_changed", { model: id, version });
}

const boxOptionsInput = z.object({
  limits: z.object({
    L: z.tuple([z.number(), z.number()]),
    W: z.tuple([z.number(), z.number()]),
    H: z.tuple([z.number(), z.number()]),
  }),
  qty: z.object({ step: z.number(), default: z.number(), recommended: z.number() }),
});

export async function saveBoxOptions(
  id: string,
  raw: z.input<typeof boxOptionsInput>,
): Promise<ConfiguratorResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = boxOptionsInput.safeParse(raw);
  if (!parsed.success) return failed();
  const { limits, qty } = parsed.data;
  const errors = [
    ...limitsErrors(limits).map((key) => bt("configurator.errors.limits", { dim: dims[key] })),
    ...quantitiesErrors(qty).map((key) => bt(`configurator.errors.qty.${key}`)),
  ];
  // The standard sizes on sale must stay within the new limits.
  const sizes = await db
    .select()
    .from(configSizes)
    .where(and(eq(configSizes.modelId, String(id)), eq(configSizes.archived, false)));
  for (const size of sizes) {
    const outside = sizeErrors({ L: size.lengthMm, W: size.widthMm, H: size.heightMm }, limits);
    if (outside.length > 0) {
      errors.push(
        bt("configurator.errors.sizeOutside", {
          size: `${size.lengthMm} × ${size.widthMm} × ${size.heightMm}`,
        }),
      );
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  return saveOptions(user.id, String(id), { limits, qty });
}

const sizeInput = z.object({
  id: z.number().int().positive().nullable(),
  modelId: z.string().max(50),
  L: z.number(),
  W: z.number(),
  H: z.number(),
  hintFr: z.string().max(150),
  hintAr: z.string().max(150),
  activities: z.array(z.string().max(50)).max(20),
  white: z.boolean(),
  priceBrown: z.string().max(30),
  priceWhite: z.string().max(30),
});

/** A standard size, new (id null) or changed. */
export async function saveSize(raw: z.input<typeof sizeInput>): Promise<ConfiguratorResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = sizeInput.safeParse(raw);
  if (!parsed.success) return failed();
  const input = parsed.data;
  const [model] = await db.select().from(configModels).where(eq(configModels.id, input.modelId));
  if (!model || model.type !== "box") return failed();

  const limits = (model.options as { limits?: Limits }).limits;
  const errors = limits
    ? sizeErrors(input, limits).map((key) =>
        bt("configurator.errors.size", {
          dim: dims[key],
          min: limits[key][0],
          max: limits[key][1],
        }),
      )
    : [];
  const priceBrown = priceInput(input.priceBrown);
  const priceWhite = priceInput(input.priceWhite);
  if (priceBrown === undefined || priceWhite === undefined) {
    errors.push(bt("configurator.errors.price"));
  }
  if (errors.length > 0) return { ok: false, errors };
  const hint = input.hintFr.trim()
    ? { fr: input.hintFr.trim(), ...(input.hintAr.trim() ? { ar: input.hintAr.trim() } : {}) }
    : null;
  const values = {
    modelId: input.modelId,
    lengthMm: input.L,
    widthMm: input.W,
    heightMm: input.H,
    hint,
    activities: input.activities,
    whiteAvailable: input.white,
    priceBrownMillimes: priceBrown ?? null,
    priceWhiteMillimes: priceWhite ?? null,
    editedAt: new Date(),
  };
  const label = `${input.L} × ${input.W} × ${input.H}`;
  try {
    if (input.id === null) {
      await db.insert(configSizes).values({ ...values, sortOrder: 1000 });
      return done(user.id, "size_created", { model: input.modelId, size: label });
    }
    const [result] = await db
      .update(configSizes)
      .set(values)
      .where(and(eq(configSizes.id, input.id), eq(configSizes.modelId, input.modelId)));
    if (result.affectedRows === 0) return failed();
    return done(user.id, "size_changed", { model: input.modelId, size: label });
  } catch (error) {
    // The same dimensions twice for one model (unique index).
    if (isDuplicateKey(error)) {
      return { ok: false, errors: [bt("configurator.errors.duplicate", { size: label })] };
    }
    throw error;
  }
}

/** Off sale (archived) or back on: quotes made with it keep their configuration. */
export async function setSizeArchived(id: number, archived: boolean): Promise<ConfiguratorResult> {
  const user = await backOfficeAction({ adminOnly: true });
  if (!Number.isInteger(id)) return failed();
  const [size] = await db.select().from(configSizes).where(eq(configSizes.id, id));
  if (!size) return failed();
  await db
    .update(configSizes)
    .set({ archived: archived === true, editedAt: new Date() })
    .where(eq(configSizes.id, id));
  return done(user.id, archived ? "size_archived" : "size_restored", {
    model: size.modelId,
    size: `${size.lengthMm} × ${size.widthMm} × ${size.heightMm}`,
  });
}

async function saveSetting(userId: string, key: string, value: unknown) {
  await db
    .insert(configSettings)
    .values({ key, value, updatedBy: userId })
    .onDuplicateKeyUpdate({ set: { value, updatedBy: userId } });
}

const printInput = z.object({
  showPrices: z.boolean(),
  perColourFace: z.string().max(30),
  smallRunPerColourFace: z.string().max(30),
  platePerColourFace: z.string().max(30),
  smallRunThreshold: z.number(),
  plateFreeFromQty: z.number(),
});

export async function savePrintSettings(
  raw: z.input<typeof printInput>,
): Promise<ConfiguratorResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = printInput.safeParse(raw);
  if (!parsed.success) return failed();
  const input = parsed.data;
  const prices = {
    perColourFaceMillimes: priceInput(input.perColourFace),
    smallRunPerColourFaceMillimes: priceInput(input.smallRunPerColourFace),
    platePerColourFaceMillimes: priceInput(input.platePerColourFace),
  };
  const errors: string[] = [];
  if (Object.values(prices).some((value) => value === undefined)) {
    errors.push(bt("configurator.errors.price"));
  }
  for (const key of ["smallRunThreshold", "plateFreeFromQty"] as const) {
    if (!Number.isInteger(input[key]) || input[key] < 0 || input[key] > 1_000_000) {
      errors.push(bt(`configurator.errors.${key}`));
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  await saveSetting(user.id, "showPrices", input.showPrices);
  await saveSetting(user.id, "printPrices", prices);
  await saveSetting(user.id, "smallRunThreshold", input.smallRunThreshold);
  await saveSetting(user.id, "plateFreeFromQty", input.plateFreeFromQty);
  return done(user.id, "print_changed", {});
}

const rangeRow = z.object({ min: z.number(), max: z.number(), default: z.number() });
const rangeKeys = [
  "height",
  "width",
  "depth",
  "headerHeight",
  "bottomBand",
  "shelves",
  "lip",
] as const;
const rangesInput = z.object(
  Object.fromEntries(rangeKeys.map((key) => [key, rangeRow])) as {
    [K in (typeof rangeKeys)[number]]: typeof rangeRow;
  },
);

export async function saveDisplayRanges(
  id: string,
  raw: z.input<typeof rangesInput>,
): Promise<ConfiguratorResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = rangesInput.safeParse(raw);
  if (!parsed.success) return failed();
  const wrong = rangesErrors(parsed.data);
  if (wrong.length > 0) {
    return {
      ok: false,
      errors: wrong.map((key) =>
        bt("configurator.errors.range", {
          range: bt(`configurator.display.ranges.${key as "height"}`),
        }),
      ),
    };
  }
  const [model] = await db
    .select()
    .from(configModels)
    .where(eq(configModels.id, String(id)));
  if (!model || model.type !== "display") return failed();
  return saveOptions(user.id, model.id, { ranges: parsed.data });
}

const textsInput = z.object(
  Object.fromEntries(
    ["delais", "livraison", "paiement"].flatMap((key) => [
      [`${key}Fr`, z.string().max(500)],
      [`${key}Ar`, z.string().max(500)],
    ]),
  ) as Record<string, z.ZodString>,
);

export async function saveInfoTexts(raw: Record<string, string>): Promise<ConfiguratorResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = textsInput.safeParse(raw);
  if (!parsed.success) return failed();
  const texts = Object.fromEntries(
    ["delais", "livraison", "paiement"].flatMap((key) => {
      const fr = parsed.data[`${key}Fr`]?.trim() ?? "";
      const ar = parsed.data[`${key}Ar`]?.trim() ?? "";
      // Empty: the configurator shows nothing for it.
      return fr ? [[key, { fr, ...(ar ? { ar } : {}) }]] : [];
    }),
  );
  await saveSetting(user.id, "infoTexts", texts);
  return done(user.id, "texts_changed", {});
}
