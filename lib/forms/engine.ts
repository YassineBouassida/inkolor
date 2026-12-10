import * as z from "zod";
// Relative imports with extensions: the seed script runs this file in Node directly.
import type { Catalog, Condition, Field, Option, Product } from "./definition.ts";

// One form engine for every product (docs/PRODUCT-FORMS.md). The same schema validates in the
// browser (react-hook-form) and in the Server Action, so the server never trusts the browser.
//
// Issue messages are codes, translated by the renderer:
//   required, invalid, min, max, maxLength, maxFiles, rule (params.rule = index in product.rules).

export type FormValues = Record<string, unknown>;
export type SizeValue = { preset: string; wMm: number; hMm: number };

export const customSize = "custom";

/** Text limits when a field doesn't set `maxLength`. */
export const defaultMaxLength = { text: 300, textarea: 2000 } as const;

/** Fields in form order: the product's own, then the common ones (file, delay, notes). */
export function formFields(product: Product, catalog: Catalog): Field[] {
  return [...product.fields, ...catalog.commonFields];
}

/** Options of a select, cards or checkboxes field, from the field or its option set. */
export function resolveOptions(field: Field, catalog: Catalog): Option[] {
  if (field.type !== "select" && field.type !== "cards" && field.type !== "checkboxes") return [];
  if (field.options) return field.options;
  const set =
    "optionsFrom" in field && field.optionsFrom ? catalog.optionSets[field.optionsFrom] : [];
  return (set ?? []).filter((option): option is Option => typeof option === "object");
}

/** Quantity tiers (100, 250, 500…), or null for a free quantity. */
export function resolveTiers(field: Field, catalog: Catalog): number[] | null {
  if (field.type !== "quantity" || field.mode === "free" || !field.tiersFrom) return null;
  const set = catalog.optionSets[field.tiersFrom] ?? [];
  return set.filter((tier): tier is number => typeof tier === "number");
}

export function matches(condition: Condition, values: FormValues) {
  const value = values[condition.field];
  if ("equals" in condition) return value === condition.equals;
  if ("notEquals" in condition) return value !== condition.notEquals;
  return condition.in.includes(value as string | number | boolean);
}

export function isVisible(field: Field, values: FormValues) {
  return !field.showIf || matches(field.showIf, values);
}

function isEmpty(value: unknown) {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * The values a form really submits: hidden fields (showIf) and empty answers removed.
 * A condition only looks at earlier fields, so one pass in form order is enough.
 */
export function visibleValues(fields: Field[], input: FormValues): FormValues {
  const result: FormValues = {};
  for (const field of fields) {
    const value = input[field.key];
    if (!isVisible(field, result) || value === undefined || value === null || value === "")
      continue;
    result[field.key] = value;
  }
  return result;
}

/** Keys of the fields the customer sees for these values (same order rule as visibleValues). */
export function visibleFieldKeys(fields: Field[], input: FormValues): Set<string> {
  const keys = new Set<string>();
  const shown: FormValues = {};
  for (const field of fields) {
    if (!isVisible(field, shown)) continue;
    keys.add(field.key);
    if (input[field.key] !== undefined) shown[field.key] = input[field.key];
  }
  return keys;
}

/** Starting values of the form, including those of fields hidden at first. */
export function defaultValues(product: Product, catalog: Catalog): FormValues {
  const values: FormValues = {};
  for (const field of formFields(product, catalog)) {
    if (field.default === undefined) continue;
    if (field.type === "size") {
      const preset = field.presets.find((p) => p.value === field.default);
      if (preset) values[field.key] = { preset: preset.value, wMm: preset.w, hMm: preset.h };
    } else {
      values[field.key] = field.default;
    }
  }
  return values;
}

function oneOf(allowed: readonly (string | number)[]) {
  return (value: string | number) => allowed.includes(value);
}

function fieldValueSchema(field: Field, catalog: Catalog): z.ZodType {
  switch (field.type) {
    case "select":
    case "cards": {
      const values = resolveOptions(field, catalog).map((option) => option.value);
      return z.string("invalid").refine(oneOf(values), "invalid");
    }
    case "checkboxes": {
      const values = resolveOptions(field, catalog).map((option) => option.value);
      return z
        .array(z.string("invalid").refine(oneOf(values), "invalid"), "invalid")
        .refine((list) => new Set(list).size === list.length, "invalid");
    }
    case "toggle":
      return z.boolean("invalid");
    case "number":
      // `step` is only the input's increment: a rule may allow values in between
      // (dos carré collé: any even page count, while the input steps by 4).
      return z.number("invalid").int("invalid").min(field.min, "min").max(field.max, "max");
    case "text":
      return z
        .string("invalid")
        .trim()
        .max(field.maxLength ?? defaultMaxLength.text, "maxLength");
    case "textarea":
      return z
        .string("invalid")
        .trim()
        .max(field.maxLength ?? defaultMaxLength.textarea, "maxLength");
    case "size":
      return z
        .object(
          {
            preset: z.string("invalid"),
            wMm: z.number("invalid").positive("invalid").optional(),
            hMm: z.number("invalid").positive("invalid").optional(),
          },
          "invalid",
        )
        .transform((value, ctx): SizeValue => {
          const preset = field.presets.find((p) => p.value === value.preset);
          // A preset's size always comes from the catalogue, never from the browser.
          if (preset) return { preset: preset.value, wMm: preset.w, hMm: preset.h };
          const custom = field.custom;
          const { wMm, hMm } = value;
          if (value.preset !== customSize || !field.allowCustom || !custom || !wMm || !hMm) {
            ctx.addIssue({ code: "custom", message: "invalid" });
            return z.NEVER;
          }
          if (wMm < custom.minW)
            ctx.addIssue({
              code: "custom",
              message: "min",
              path: ["wMm"],
              params: { min: custom.minW },
            });
          if (wMm > custom.maxW)
            ctx.addIssue({
              code: "custom",
              message: "max",
              path: ["wMm"],
              params: { max: custom.maxW },
            });
          if (hMm < custom.minH)
            ctx.addIssue({
              code: "custom",
              message: "min",
              path: ["hMm"],
              params: { min: custom.minH },
            });
          if (hMm > custom.maxH)
            ctx.addIssue({
              code: "custom",
              message: "max",
              path: ["hMm"],
              params: { max: custom.maxH },
            });
          return { preset: customSize, wMm, hMm };
        });
    case "dimensions":
      return z.strictObject(
        Object.fromEntries(
          field.axes.map((axis) => [
            axis,
            z.number("invalid").min(field.min, "min").max(field.max, "max"),
          ]),
        ),
        "invalid",
      );
    case "quantity": {
      const tiers = resolveTiers(field, catalog);
      const quantity = z.number("invalid").int("invalid");
      if (tiers) return quantity.refine(oneOf(tiers), "invalid");
      return quantity.min(field.min ?? 1, "min").max(field.max ?? 1_000_000, "max");
    }
    case "file":
      // Ids from POST /api/uploads; the server checks they exist when the form is sent.
      return z.array(z.uuid("invalid"), "invalid").max(field.maxFiles, "maxFiles");
  }
}

/**
 * The zod schema of a product's form. Hidden fields are dropped before validation (so a stale
 * hidden value never blocks), unknown keys are stripped (a price sent by the browser is ignored),
 * required fields are checked only when visible, then the product's cross-field rules run.
 */
export function buildZodSchema(product: Product, catalog: Catalog) {
  const fields = formFields(product, catalog);
  const shape = Object.fromEntries(
    fields.map((field) => [field.key, fieldValueSchema(field, catalog).optional()]),
  );

  return z.preprocess(
    (input) => visibleValues(fields, (input ?? {}) as FormValues),
    z.object(shape).superRefine((values: FormValues, ctx) => {
      for (const field of fields) {
        if (field.required && isVisible(field, values) && isEmpty(values[field.key])) {
          ctx.addIssue({ code: "custom", message: "required", path: [field.key] });
        }
      }
      product.rules?.forEach((rule, index) => {
        const value = values[rule.then.field];
        if (!matches(rule.if, values) || typeof value !== "number") return;
        const { min, max, multipleOf } = rule.then;
        if (
          (min !== undefined && value < min) ||
          (max !== undefined && value > max) ||
          (multipleOf !== undefined && value % multipleOf !== 0)
        ) {
          ctx.addIssue({
            code: "custom",
            message: "rule",
            path: [rule.then.field],
            params: { rule: index },
          });
        }
      });
    }),
  );
}

export type QuoteReason =
  | { kind: "product" }
  | { kind: "option"; field: string; value: string }
  | { kind: "toggle"; field: string };

/**
 * Why a configuration can only get a quote (docs/PRODUCT-FORMS.md §2): a quote-only product, a
 * chosen option with `forcesQuote`, or a toggle with `forcesQuoteIfTrue` switched on.
 * Missing prices are the pricing engine's business (Phase 3).
 */
export function quoteReasons(product: Product, catalog: Catalog, input: FormValues): QuoteReason[] {
  const reasons: QuoteReason[] = [];
  if (product.kind === "quote" || product.pricing.mode === "quote")
    reasons.push({ kind: "product" });
  const fields = formFields(product, catalog);
  const values = visibleValues(fields, input);
  for (const field of fields) {
    const value = values[field.key];
    if (field.type === "toggle" && field.forcesQuoteIfTrue && value === true) {
      reasons.push({ kind: "toggle", field: field.key });
      continue;
    }
    const chosen = Array.isArray(value) ? value : [value];
    for (const option of resolveOptions(field, catalog)) {
      if (option.forcesQuote && chosen.includes(option.value)) {
        reasons.push({ kind: "option", field: field.key, value: option.value });
      }
    }
  }
  return reasons;
}

/**
 * Consistency of a product with the catalogue, beyond its shape: unique keys, existing option
 * sets, conditions that look at earlier fields only, rules on number fields, valid defaults.
 */
export function checkProduct(product: Product, catalog: Catalog): string[] {
  const problems: string[] = [];
  const fields = formFields(product, catalog);
  const seen = new Map<string, Field>();
  for (const field of fields) {
    if (seen.has(field.key)) problems.push(`duplicate field "${field.key}"`);
    if ("optionsFrom" in field && field.optionsFrom && !catalog.optionSets[field.optionsFrom]) {
      problems.push(`"${field.key}": unknown option set "${field.optionsFrom}"`);
    }
    if (field.type === "quantity" && field.tiersFrom && !resolveTiers(field, catalog)?.length) {
      problems.push(`"${field.key}": unknown or empty tiers "${field.tiersFrom}"`);
    }
    if (field.showIf && !seen.has(field.showIf.field)) {
      problems.push(
        `"${field.key}": showIf must look at an earlier field, not "${field.showIf.field}"`,
      );
    }
    seen.set(field.key, field);
  }
  for (const rule of product.rules ?? []) {
    const target = seen.get(rule.then.field);
    if (target?.type !== "number" && target?.type !== "quantity") {
      problems.push(`rule on "${rule.then.field}": not a number field`);
    }
    if (!seen.has(rule.if.field))
      problems.push(`rule condition on unknown field "${rule.if.field}"`);
  }
  if (product.pricing.mode === "grid") {
    const { keys, derived } = product.pricing;
    for (const pricingKey of keys) {
      if (!seen.has(pricingKey) && !derived?.[pricingKey]) {
        problems.push(`pricing key "${pricingKey}" is not a field`);
      }
    }
  }
  const defaults = buildZodSchema(product, catalog).safeParse(defaultValues(product, catalog));
  for (const issue of defaults.success ? [] : defaults.error.issues) {
    if (issue.message !== "required")
      problems.push(`default of "${issue.path.join(".")}": ${issue.message}`);
  }
  return problems;
}
