import * as z from "zod";

// The shape of a product in seed/products.json (docs/PRODUCT-FORMS.md §1), checked at import so a
// mistake in the JSON fails the seed instead of breaking a form. Types are inferred from here.

const localized = z.object({
  fr: z.string().min(1),
  ar: z.string().optional(),
  en: z.string().optional(),
});

const scalar = z.union([z.string(), z.number(), z.boolean()]);

export const conditionSchema = z.union([
  z.strictObject({ field: z.string(), equals: scalar }),
  z.strictObject({ field: z.string(), notEquals: scalar }),
  z.strictObject({ field: z.string(), in: z.array(scalar).min(1) }),
]);

export const optionSchema = z.looseObject({
  value: z.string().min(1),
  label: localized,
  hint: localized.optional(),
  forcesQuote: z.boolean().optional(),
});

const base = {
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/),
  label: localized,
  hint: localized.optional(),
  required: z.boolean().optional(),
  showIf: conditionSchema.optional(),
  default: z.unknown().optional(),
};

const choiceField = (type: "select" | "cards") =>
  z
    .object({
      ...base,
      type: z.literal(type),
      options: z.array(optionSchema).min(1).optional(),
      optionsFrom: z.string().optional(),
    })
    .refine((field) => !!field.options !== !!field.optionsFrom, {
      message: "Give either options or optionsFrom",
    });

export const fieldSchema = z.union([
  choiceField("select"),
  choiceField("cards"),
  z.object({ ...base, type: z.literal("checkboxes"), options: z.array(optionSchema).min(1) }),
  z.object({ ...base, type: z.literal("toggle"), forcesQuoteIfTrue: z.boolean().optional() }),
  z.object({
    ...base,
    type: z.literal("number"),
    min: z.number(),
    max: z.number(),
    // The +/− increment of the input, not a validation rule (see buildZodSchema).
    step: z.number().positive().optional(),
  }),
  z.object({ ...base, type: z.literal("text"), maxLength: z.number().int().positive().optional() }),
  z.object({
    ...base,
    type: z.literal("textarea"),
    maxLength: z.number().int().positive().optional(),
  }),
  z.object({
    ...base,
    type: z.literal("size"),
    // Unit shown to the customer; widths and heights (presets, limits, values) are always mm.
    unit: z.enum(["mm", "cm"]),
    presets: z
      .array(
        z.object({
          value: z.string().min(1),
          label: localized,
          w: z.number().positive(),
          h: z.number().positive(),
        }),
      )
      .min(1),
    allowCustom: z.boolean(),
    custom: z
      .object({ minW: z.number(), maxW: z.number(), minH: z.number(), maxH: z.number() })
      .optional(),
  }),
  z.object({
    ...base,
    type: z.literal("dimensions"),
    axes: z.array(z.enum(["w", "h", "l", "d"])).min(1),
    // Values and limits in this unit.
    unit: z.enum(["mm", "cm"]),
    min: z.number(),
    max: z.number(),
  }),
  z.object({
    ...base,
    type: z.literal("quantity"),
    tiersFrom: z.string().optional(),
    mode: z.enum(["tiers", "free"]).optional(),
    min: z.number().int().positive().optional(),
    max: z.number().int().positive().optional(),
  }),
  z.object({
    ...base,
    type: z.literal("file"),
    accept: z.array(z.string()).min(1),
    maxFiles: z.number().int().positive(),
  }),
]);

export const ruleSchema = z.object({
  if: conditionSchema,
  then: z.object({
    field: z.string(),
    min: z.number().optional(),
    max: z.number().optional(),
    multipleOf: z.number().positive().optional(),
  }),
  message: localized,
});

export const productSchema = z.looseObject({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  category: z.string(),
  kind: z.enum(["2d", "quote"]),
  name: localized,
  summary: localized.optional(),
  pricing: z.union([
    z.object({
      mode: z.literal("grid"),
      keys: z.array(z.string()),
      addons: z.array(z.string()).optional(),
      derived: z.record(z.string(), z.string()).optional(),
    }),
    z.object({
      mode: z.literal("area"),
      materialKey: z.string(),
      minAreaM2: z.number(),
      addons: z.array(z.string()).optional(),
    }),
    z.object({ mode: z.literal("quote") }),
  ]),
  fields: z.array(fieldSchema).min(1),
  rules: z.array(ruleSchema).optional(),
  configurator: z.string().optional(),
});

/** What every form shares: option sets (`optionsFrom`, `tiersFrom`) and the common fields. */
export const catalogSchema = z.object({
  optionSets: z.record(z.string(), z.union([z.array(optionSchema), z.array(z.number().int())])),
  commonFields: z.array(fieldSchema),
});

export type Localized = z.infer<typeof localized>;
export type Condition = z.infer<typeof conditionSchema>;
export type Option = z.infer<typeof optionSchema>;
export type Field = z.infer<typeof fieldSchema>;
export type Rule = z.infer<typeof ruleSchema>;
export type Product = z.infer<typeof productSchema>;
export type Catalog = z.infer<typeof catalogSchema>;
