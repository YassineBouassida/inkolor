import type { Catalog, Field, Product } from "@/lib/forms/definition";
import {
  customSize,
  formFields,
  quoteReasons,
  resolveOptions,
  visibleValues,
  type FormValues,
  type SizeValue,
} from "@/lib/forms/engine";

// The pricing engine (docs/PRODUCT-FORMS.md §6, docs/PLAN.md P3.1), server side, in millimes.
//
// - grid: the table cell of the chosen combination at the chosen quantity tier (the cell is
//   the total HT for that tier);
// - area: max(area, minAreaM2) × price per m² of the material, per piece;
// - add-ons on the options the product lists: per piece, per m² or linear metre (area), once
//   per order, or a percentage of the base;
// - express turnaround: a percentage, set like an add-on ("turnaround=express").
//
// Anything without a price is "Sur devis", with the reasons: nothing is ever guessed. That
// includes an add-on option with no row, even a plain one ("cut=rectangle"): the shop enters 0
// for an option that costs nothing extra.

/** One row of `product_prices` (amount: millimes HT, or hundredths of a percent). */
export type PriceRow = {
  kind: "grid" | "area" | "addon";
  combo: string;
  quantity: number;
  unit: "tier" | "piece" | "order" | "m2" | "linear_m" | "percent";
  amount: number;
};

export type PriceReason =
  | { kind: "quoteOnly" }
  | { kind: "forcesQuote"; field: string }
  | { kind: "customSize" }
  | { kind: "quantity" }
  | { kind: "missing"; combo: string }
  | { kind: "derived"; key: string };

export type Price =
  | { kind: "quote"; reasons: PriceReason[] }
  | {
      kind: "price";
      quantity: number;
      /** HT: the base, each add-on, the express surcharge. */
      base: number;
      addons: { combo: string; amount: number }[];
      express: number;
      totalHt: number;
      vat: number;
      totalTtc: number;
      /** Per piece, TTC, rounded: what the form shows under the total. */
      unitTtc: number;
    };

/** A value as it appears in a price row's combo ("format=standard"). */
export function comboValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "boolean") return value ? "oui" : "non";
  if (Array.isArray(value)) return [...value].map(String).sort().join("+");
  if (typeof value === "object" && "preset" in value) return String((value as SizeValue).preset);
  return String(value);
}

/** The rows' combo for some keys: "key=value;key=value", in the keys' order. */
export function comboOf(keys: string[], values: FormValues) {
  return keys.map((key) => `${key}=${comboValue(values[key])}`).join(";");
}

/** The stickers' size bands (the derived key "sizeBand"), smallest first. */
export const sizeBands = ["<=50", "<=100", "<=200", ">200"] as const;

// Derived keys (docs/PRODUCT-FORMS.md §6): computed from the values before the lookup.
const derivations: Record<string, (values: FormValues) => string | null> = {
  // Stickers: the largest side (or the diameter), in bands.
  sizeBand: (values) => {
    const dimensions = values.dimensions as { w?: number; h?: number } | undefined;
    const size =
      typeof values.diameter === "number"
        ? values.diameter
        : dimensions && typeof dimensions.w === "number" && typeof dimensions.h === "number"
          ? Math.max(dimensions.w, dimensions.h)
          : null;
    if (size === null) return null;
    if (size <= 50) return sizeBands[0];
    if (size <= 100) return sizeBands[1];
    if (size <= 200) return sizeBands[2];
    return sizeBands[3];
  },
};

/** The dimensions of an area product, in metres. */
function metres(field: Field | undefined, value: unknown) {
  if (!field || field.type !== "dimensions" || !value || typeof value !== "object") return null;
  const { w, h } = value as { w?: number; h?: number };
  if (typeof w !== "number" || typeof h !== "number") return null;
  const perMetre = field.unit === "cm" ? 100 : 1000;
  return { w: w / perMetre, h: h / perMetre };
}

const percentOf = (millimes: number, basisPoints: number) =>
  Math.round((millimes * basisPoints) / 10000);

export function price(
  product: Product,
  catalog: Catalog,
  input: FormValues,
  rows: PriceRow[],
  vatBasisPoints: number,
): Price {
  const fields = formFields(product, catalog);
  const values = visibleValues(fields, input);
  const reasons: PriceReason[] = [];
  for (const reason of quoteReasons(product, catalog, values)) {
    reasons.push(
      reason.kind === "product"
        ? { kind: "quoteOnly" }
        : { kind: "forcesQuote", field: reason.field },
    );
  }
  if (product.pricing.mode === "quote") return { kind: "quote", reasons };
  const pricing = product.pricing;

  const find = (kind: PriceRow["kind"], combo: string, quantity = 0) =>
    rows.find((row) => row.kind === kind && row.combo === combo && row.quantity === quantity);
  const quantityField = fields.find((field) => field.type === "quantity");
  const quantity = quantityField ? Number(values[quantityField.key]) : 1;
  if (!Number.isInteger(quantity) || quantity < 1) reasons.push({ kind: "quantity" });

  let base = 0;
  // Per piece, for the area add-ons.
  let area = 0;
  let perimeter = 0;
  if (pricing.mode === "grid") {
    const keyed: FormValues = { ...values };
    for (const key of Object.keys(pricing.derived ?? {})) {
      const derived = derivations[key]?.(values) ?? null;
      if (derived === null) reasons.push({ kind: "derived", key });
      else keyed[key] = derived;
    }
    // A size typed by the customer has no row in a grid: the shop prices it.
    for (const key of pricing.keys) {
      const value = keyed[key] as Partial<SizeValue> | undefined;
      if (value && typeof value === "object" && value.preset === customSize) {
        reasons.push({ kind: "customSize" });
      }
    }
    const combo = comboOf(pricing.keys, keyed);
    const cell = find("grid", combo, quantity);
    if (!cell) {
      // A quantity between the tiers, or simply no price yet.
      const anyTier = rows.some((row) => row.kind === "grid" && row.combo === combo);
      reasons.push(anyTier ? { kind: "quantity" } : { kind: "missing", combo });
    } else base = cell.amount;
  } else {
    const size = metres(
      fields.find((field) => field.type === "dimensions"),
      values[fields.find((field) => field.type === "dimensions")?.key ?? ""],
    );
    const combo = `${pricing.materialKey}=${comboValue(values[pricing.materialKey])}`;
    const material = find("area", combo);
    if (!size) reasons.push({ kind: "customSize" });
    else {
      area = Math.max(size.w * size.h, pricing.minAreaM2);
      perimeter = 2 * (size.w + size.h);
    }
    if (!material) reasons.push({ kind: "missing", combo });
    else base = Math.round(area * material.amount) * quantity;
  }

  // Add-ons: each chosen option of the listed fields (a toggle counts when on).
  const addons: { combo: string; amount: number }[] = [];
  for (const key of pricing.addons ?? []) {
    const field = fields.find((candidate) => candidate.key === key);
    const value = values[key];
    if (!field || value === undefined || value === false || value === "") continue;
    const chosen =
      field.type === "toggle"
        ? ["oui"]
        : (Array.isArray(value) ? value : [value]).map(String).filter((option) =>
            // Only real options of the field: never a price for something else.
            resolveOptions(field, catalog).some((candidate) => candidate.value === option),
          );
    for (const option of chosen) {
      const combo = `${key}=${option}`;
      const row = find("addon", combo);
      if (!row) {
        reasons.push({ kind: "missing", combo });
        continue;
      }
      const amount = {
        piece: row.amount * quantity,
        order: row.amount,
        m2: Math.round(row.amount * area) * quantity,
        linear_m: Math.round(row.amount * perimeter) * quantity,
        percent: percentOf(base, row.amount),
        tier: row.amount,
      }[row.unit];
      addons.push({ combo, amount });
    }
  }

  // Express: a percentage of everything above.
  let express = 0;
  if (values.turnaround === "express") {
    const row = find("addon", "turnaround=express");
    if (!row || row.unit !== "percent")
      reasons.push({ kind: "missing", combo: "turnaround=express" });
    else
      express = percentOf(base + addons.reduce((sum, addon) => sum + addon.amount, 0), row.amount);
  }

  if (reasons.length > 0) return { kind: "quote", reasons };
  const totalHt = base + addons.reduce((sum, addon) => sum + addon.amount, 0) + express;
  const vat = percentOf(totalHt, vatBasisPoints);
  const totalTtc = totalHt + vat;
  return {
    kind: "price",
    quantity,
    base,
    addons,
    express,
    totalHt,
    vat,
    totalTtc,
    unitTtc: Math.round(totalTtc / quantity),
  };
}
