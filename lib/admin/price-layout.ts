import type { Catalog, Condition, Field, Product } from "@/lib/forms/definition";
import {
  formFields,
  matches,
  resolveOptions,
  resolveTiers,
  type FormValues,
} from "@/lib/forms/engine";
import { localized } from "@/lib/localized";
import { sizeBands, type PriceRow } from "@/lib/pricing/price";
import { bt } from "./i18n";

// The shape of a product's price table (docs/PLAN.md P3.2), read from the product itself: the
// grid's columns and the values each takes, the quantity tiers, the add-ons and their units.
// Shared by the price editor, its CSV and the action that saves it, so the browser and the
// server agree on what a valid row is. Rows follow lib/pricing/price.ts (docs/PRODUCT-FORMS.md §6).

export type Unit = PriceRow["unit"];
export type Choice = { value: string; label: string };

/** A key of the grid, or the material of an area product. */
export type KeyColumn = {
  key: string;
  label: string;
  /** The values it takes; null for a number (any whole number in `range`). */
  choices: Choice[] | null;
  range: { min: number; max: number } | null;
  /** "" is a value too: the field is hidden for some answers (showIf). */
  canBeEmpty: boolean;
  showIf: Condition | null;
  type: Field["type"] | "derived";
};

export type AddonLine = { field: string; fieldLabel: string; option: string; label: string };

type Common = { addons: AddonLine[]; units: Unit[]; express: boolean };
export type PriceLayout =
  | (Common & { mode: "grid"; columns: KeyColumn[]; tiers: number[] })
  | (Common & { mode: "area"; material: KeyColumn });

/** The largest amount a cell takes: 1 000 000 DT, or 1000 % (hundredths). */
export const maxAmount = 1_000_000_000;
export const maxPercent = 100_000;

/** The express surcharge's row (lib/pricing/price.ts). */
export const expressCombo = "turnaround=express";

function column(field: Field, catalog: Catalog): KeyColumn {
  const fr = (value: { fr: string }) => localized(value, "fr");
  let choices: Choice[] | null;
  let range: KeyColumn["range"] = null;
  if (field.type === "size") {
    choices = field.presets.map((preset) => ({ value: preset.value, label: fr(preset.label) }));
  } else if (field.type === "toggle") {
    choices = [
      { value: "oui", label: bt("prices.yes") },
      { value: "non", label: bt("prices.no") },
    ];
  } else if (field.type === "number") {
    choices = null;
    range = { min: field.min, max: field.max };
  } else {
    choices = resolveOptions(field, catalog).map((option) => ({
      value: option.value,
      label: fr(option.label),
    }));
  }
  return {
    key: field.key,
    label: fr(field.label),
    choices,
    range,
    canBeEmpty: !!field.showIf,
    showIf: field.showIf ?? null,
    type: field.type,
  };
}

/** The table of a product, or null when it has none (on quote, or a grid without tiers). */
export function priceLayout(product: Product, catalog: Catalog): PriceLayout | null {
  const pricing = product.pricing;
  if (pricing.mode === "quote") return null;
  const fields = formFields(product, catalog);
  const byKey = (key: string) => fields.find((field) => field.key === key);

  const addons: AddonLine[] = [];
  for (const key of pricing.addons ?? []) {
    const field = byKey(key);
    if (!field) continue;
    const fieldLabel = localized(field.label, "fr");
    const options =
      field.type === "toggle"
        ? [{ value: "oui", label: bt("prices.yes") }]
        : resolveOptions(field, catalog).map((option) => ({
            value: option.value,
            label: localized(option.label, "fr"),
          }));
    for (const option of options) {
      addons.push({ field: key, fieldLabel, option: option.value, label: option.label });
    }
  }
  const turnaround = byKey("turnaround");
  const express =
    !!turnaround &&
    resolveOptions(turnaround, catalog).some((option) => option.value === "express");

  if (pricing.mode === "area") {
    const material = byKey(pricing.materialKey);
    if (!material) return null;
    return {
      mode: "area",
      material: column(material, catalog),
      addons,
      units: ["piece", "order", "m2", "linear_m", "percent"],
      express,
    };
  }

  const quantity = fields.find((field) => field.type === "quantity");
  const tiers = quantity ? resolveTiers(quantity, catalog) : null;
  if (!tiers || tiers.length === 0) return null;
  const columns: KeyColumn[] = [];
  for (const key of pricing.keys) {
    if (pricing.derived && key in pricing.derived) {
      if (key !== "sizeBand") return null;
      columns.push({
        key,
        label: bt("prices.derived.sizeBand"),
        choices: sizeBands.map((band) => ({
          value: band,
          label: `${band.replace("<=", "≤ ").replace(">", "> ")} mm`,
        })),
        range: null,
        canBeEmpty: false,
        showIf: null,
        type: "derived",
      });
      continue;
    }
    const field = byKey(key);
    if (!field) return null;
    columns.push(column(field, catalog));
  }
  return { mode: "grid", columns, tiers, addons, units: ["piece", "order", "percent"], express };
}

/** A grid row's combo, as stored: "format=standard;paper=couche-mat-350". */
export function gridCombo(columns: KeyColumn[], values: string[]) {
  return columns.map((column, index) => `${column.key}=${values[index] ?? ""}`).join(";");
}

/** A stored combo back into values in column order, or null when its keys aren't these. */
export function splitCombo(columns: KeyColumn[], combo: string) {
  const parts = combo.split(";");
  if (parts.length !== columns.length) return null;
  const values: string[] = [];
  for (const [index, part] of parts.entries()) {
    // Split at the first "=" only: a size band is "<=50".
    const at = part.indexOf("=");
    if (at < 0 || part.slice(0, at) !== columns[index].key) return null;
    values.push(part.slice(at + 1));
  }
  return values;
}

/** The values as the form would hold them, for the columns' conditions. */
function typed(columns: KeyColumn[], values: string[]): FormValues {
  const result: FormValues = {};
  for (const [index, column] of columns.entries()) {
    const value = values[index];
    if (value === "") continue;
    result[column.key] =
      column.type === "toggle" ? value === "oui" : column.type === "number" ? Number(value) : value;
  }
  return result;
}

/**
 * Whether a grid row is one the form can produce: each value one of its column's, empty
 * exactly when the field is hidden, a number whole and in range. (An optional field left empty
 * has no row: that request is on quote.)
 */
export function checkGridValues(columns: KeyColumn[], values: string[]) {
  if (values.length !== columns.length) return false;
  const keys = new Set(columns.map((column) => column.key));
  const form = typed(columns, values);
  return columns.every((column, index) => {
    const value = values[index];
    // A condition on another column is decided by the row; on a field outside the grid, not.
    const shown =
      column.showIf && keys.has(column.showIf.field) ? matches(column.showIf, form) : null;
    if (value === "") return shown === false || (shown === null && column.canBeEmpty);
    if (shown === false) return false;
    if (column.choices) return column.choices.some((choice) => choice.value === value);
    const number = Number(value);
    return (
      /^\d+$/.test(value) &&
      !!column.range &&
      number >= column.range.min &&
      number <= column.range.max
    );
  });
}

/**
 * Every row of a grid, when it can be listed: no number column and at most `limit` rows.
 * Otherwise null, and the shop adds the rows it prices.
 */
export function suggestedRows(columns: KeyColumn[], limit = 1000): string[][] | null {
  const lists: string[][] = [];
  for (const column of columns) {
    if (!column.choices) return null;
    lists.push([
      ...column.choices.map((choice) => choice.value),
      ...(column.canBeEmpty ? [""] : []),
    ]);
  }
  if (lists.reduce((count, list) => count * list.length, 1) > 50 * limit) return null;
  let rows: string[][] = [[]];
  for (const list of lists) rows = rows.flatMap((row) => list.map((value) => [...row, value]));
  const valid = rows.filter((row) => checkGridValues(columns, row));
  return valid.length <= limit ? valid : null;
}

/** Whether a row belongs in this product's table. */
export function checkRow(layout: PriceLayout, row: PriceRow) {
  const limit = row.unit === "percent" ? maxPercent : maxAmount;
  if (!Number.isInteger(row.amount) || row.amount < 0 || row.amount > limit) return false;
  if (row.kind === "addon") {
    if (row.quantity !== 0) return false;
    if (row.combo === expressCombo) return layout.express && row.unit === "percent";
    return (
      layout.addons.some((addon) => `${addon.field}=${addon.option}` === row.combo) &&
      layout.units.includes(row.unit)
    );
  }
  if (layout.mode === "area") {
    const prefix = `${layout.material.key}=`;
    return (
      row.kind === "area" &&
      row.unit === "m2" &&
      row.quantity === 0 &&
      row.combo.startsWith(prefix) &&
      !!layout.material.choices?.some((choice) => `${prefix}${choice.value}` === row.combo)
    );
  }
  const values = row.kind === "grid" ? splitCombo(layout.columns, row.combo) : null;
  return (
    row.kind === "grid" &&
    row.unit === "tier" &&
    layout.tiers.includes(row.quantity) &&
    !!values &&
    checkGridValues(layout.columns, values)
  );
}
