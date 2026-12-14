import { dinarsInput, parseDinars } from "@/lib/money";
import type { PriceRow } from "@/lib/pricing/price";
import { checkGridValues, gridCombo, maxAmount, type PriceLayout } from "./price-layout";

// A price table as a CSV file, so the shop can fill it in Excel (docs/BACK-OFFICE.md, Prix):
// the grid (one line per combination, one column per quantity tier) or the materials of an area
// product. Add-ons and express stay in the page. Written the way a French-language Excel opens
// and saves it: ";" between columns, decimal commas, UTF-8 with a BOM for the accents.
// Reading accepts ";", "," or tabs, and either decimal mark.

/** The header of an area product's price column. */
export const areaPriceColumn = "prix_m2";

const bom = "﻿";

export function writeCsv(lines: string[][]) {
  const cell = (value: string) =>
    /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  return bom + lines.map((line) => line.map(cell).join(";")).join("\r\n") + "\r\n";
}

export function readCsv(text: string): string[][] {
  const source = text.startsWith(bom) ? text.slice(1) : text;
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const counts = [";", ",", "\t"].map((mark) => [mark, firstLine.split(mark).length] as const);
  const delimiter = counts.reduce((best, next) => (next[1] > best[1] ? next : best))[0];

  const lines: string[][] = [];
  let line: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      line.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index++;
      line.push(cell);
      lines.push(line);
      line = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || line.length > 0) {
    line.push(cell);
    lines.push(line);
  }
  return lines;
}

/**
 * The table's CSV: the given grid rows (values in column order) or every material, with the
 * saved amounts and empty cells where there is no price.
 */
export function tableCsv(layout: PriceLayout, rows: PriceRow[], gridRows: string[][]) {
  const amount = (kind: PriceRow["kind"], combo: string, quantity: number) => {
    const row = rows.find(
      (candidate) =>
        candidate.kind === kind && candidate.combo === combo && candidate.quantity === quantity,
    );
    return row ? dinarsInput(row.amount) : "";
  };
  if (layout.mode === "area") {
    const { key, choices } = layout.material;
    return writeCsv([
      [key, areaPriceColumn],
      ...(choices ?? []).map((choice) => [
        choice.value,
        amount("area", `${key}=${choice.value}`, 0),
      ]),
    ]);
  }
  return writeCsv([
    [...layout.columns.map((column) => column.key), ...layout.tiers.map(String)],
    ...gridRows.map((values) => {
      const combo = gridCombo(layout.columns, values);
      return [...values, ...layout.tiers.map((tier) => amount("grid", combo, tier))];
    }),
  ]);
}

/** A cell of the table set by a file: an amount, or null to remove the price. */
export type CsvCell = {
  kind: "grid" | "area";
  combo: string;
  quantity: number;
  amount: number | null;
};
export type CsvError = { line: number; code: "header" | "row" | "amount" | "duplicate" | "empty" };

/**
 * Reads a table's CSV: the cells it sets, or what's wrong with it, line by line. Lines missing
 * from the file change nothing; an empty cell removes that price.
 */
export function readTableCsv(layout: PriceLayout, text: string) {
  const lines = readCsv(text)
    .map((line, index) => ({ number: index + 1, cells: line.map((cell) => cell.trim()) }))
    .filter((line) => line.cells.some((cell) => cell !== ""));
  const cells: CsvCell[] = [];
  const errors: CsvError[] = [];
  const [header, ...body] = lines;
  if (!header) return { cells, errors: [{ line: 1, code: "empty" }] as CsvError[] };

  const keys =
    layout.mode === "grid" ? layout.columns.map((column) => column.key) : [layout.material.key];
  const priceHeaders = header.cells.slice(keys.length);
  const quantities =
    layout.mode === "grid"
      ? priceHeaders.map((cell) => (/^\d+$/.test(cell) ? Number(cell) : NaN))
      : [0];
  const headerOk =
    keys.every((key, index) => header.cells[index]?.toLowerCase() === key.toLowerCase()) &&
    (layout.mode === "grid"
      ? quantities.length > 0 &&
        quantities.every((tier) => layout.tiers.includes(tier)) &&
        new Set(quantities).size === quantities.length
      : priceHeaders.length === 1 && priceHeaders[0].toLowerCase() === areaPriceColumn);
  if (!headerOk) return { cells, errors: [{ line: header.number, code: "header" }] as CsvError[] };

  const seen = new Set<string>();
  for (const line of body) {
    const values = keys.map((_, index) => line.cells[index] ?? "");
    let combo: string;
    if (layout.mode === "grid") {
      if (!checkGridValues(layout.columns, values)) {
        errors.push({ line: line.number, code: "row" });
        continue;
      }
      combo = gridCombo(layout.columns, values);
    } else {
      if (!layout.material.choices?.some((choice) => choice.value === values[0])) {
        errors.push({ line: line.number, code: "row" });
        continue;
      }
      combo = `${layout.material.key}=${values[0]}`;
    }
    if (seen.has(combo)) {
      errors.push({ line: line.number, code: "duplicate" });
      continue;
    }
    seen.add(combo);
    const amounts = quantities.map((_, index) => {
      const text = line.cells[keys.length + index] ?? "";
      if (text === "") return null;
      const millimes = parseDinars(text);
      return millimes !== null && millimes >= 0 && millimes <= maxAmount ? millimes : undefined;
    });
    if (amounts.includes(undefined)) {
      errors.push({ line: line.number, code: "amount" });
      continue;
    }
    for (const [index, quantity] of quantities.entries()) {
      cells.push({
        kind: layout.mode,
        combo,
        quantity,
        amount: amounts[index] as number | null,
      });
    }
  }
  return { cells, errors };
}
