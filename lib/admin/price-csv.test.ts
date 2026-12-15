import { describe, expect, it } from "vitest";
import { readSeed } from "@/db/seed-data";
import { catalogSchema, productSchema, type Catalog } from "@/lib/forms/definition";
import type { PriceRow } from "@/lib/pricing/price";
import { areaPriceColumn, readCsv, readTableCsv, tableCsv, writeCsv } from "./price-csv";
import { priceLayout, suggestedRows, type PriceLayout } from "./price-layout";

const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
  "products.json",
);
const catalog: Catalog = catalogSchema.parse(seed);
const layout = (slug: string) =>
  priceLayout(
    productSchema.parse(seed.products.find((raw) => (raw as { slug: string }).slug === slug)),
    catalog,
  )!;
const rollUp = layout("roll-up") as Extract<PriceLayout, { mode: "grid" }>;
const saved: PriceRow = {
  kind: "grid",
  combo: "format=85x200;quality=standard",
  quantity: 1,
  unit: "tier",
  amount: 150_000,
};

describe("CSV", () => {
  it("writes for a French Excel and reads it back, quotes and all", () => {
    const text = writeCsv([
      ["a", "b;c", 'd"e'],
      ["1", "", "line\nbreak"],
    ]);
    expect(text.startsWith("﻿")).toBe(true);
    expect(text).toContain('a;"b;c";"d""e"\r\n');
    expect(readCsv(text)).toEqual([
      ["a", "b;c", 'd"e'],
      ["1", "", "line\nbreak"],
    ]);
    // A file saved with commas (or tabs) between columns reads the same.
    expect(readCsv('a,b\n1,"2,5"\n')).toEqual([
      ["a", "b"],
      ["1", "2,5"],
    ]);
    expect(readCsv("a\tb\r\n1\t2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("the table's CSV", () => {
  const rows = suggestedRows(rollUp.columns)!;

  it("exports a line per combination and a column per tier", () => {
    const lines = readCsv(tableCsv(rollUp, [saved], rows));
    expect(lines[0]).toEqual(["format", "quality", "1", "2", "5", "10", "20", "50", "100"]);
    expect(lines).toHaveLength(1 + 6);
    expect(lines[1]).toEqual(["85x200", "standard", "150,000", "", "", "", "", "", ""]);
  });

  it("reads back the cells a file sets, an empty cell removing a price", () => {
    const text = [
      "format;quality;1;5",
      "85x200;standard;;600",
      "120x200;premium;210,5;900.250",
    ].join("\n");
    const { cells, errors } = readTableCsv(rollUp, text);
    expect(errors).toEqual([]);
    expect(cells).toEqual([
      { kind: "grid", combo: "format=85x200;quality=standard", quantity: 1, amount: null },
      { kind: "grid", combo: "format=85x200;quality=standard", quantity: 5, amount: 600_000 },
      { kind: "grid", combo: "format=120x200;quality=premium", quantity: 1, amount: 210_500 },
      { kind: "grid", combo: "format=120x200;quality=premium", quantity: 5, amount: 900_250 },
    ]);
    // The exported file reads back as it was.
    const exported = readTableCsv(rollUp, tableCsv(rollUp, [saved], rows));
    expect(exported.errors).toEqual([]);
    expect(exported.cells.filter((cell) => cell.amount !== null)).toEqual([
      { kind: "grid", combo: saved.combo, quantity: 1, amount: 150_000 },
    ]);
  });

  it("refuses a file that doesn't fit, line by line", () => {
    const errors = (text: string) => readTableCsv(rollUp, text).errors;
    expect(errors("")).toEqual([{ line: 1, code: "empty" }]);
    expect(errors("format;qualite;1\n")).toEqual([{ line: 1, code: "header" }]);
    expect(errors("format;quality;3\n")).toEqual([{ line: 1, code: "header" }]);
    expect(errors("format;quality;1;1\n")).toEqual([{ line: 1, code: "header" }]);
    expect(
      errors(
        [
          "format;quality;1",
          "85x200;standard;150",
          "85x200;deluxe;150",
          "85x200;premium;cent",
          "100x200;premium;-4",
          "85x200;standard;160",
        ].join("\n"),
      ),
    ).toEqual([
      { line: 3, code: "row" },
      { line: 4, code: "amount" },
      { line: 5, code: "amount" },
      { line: 6, code: "duplicate" },
    ]);
  });

  it("covers the materials of an area product", () => {
    const banners = layout("baches-banderoles");
    const material: PriceRow = {
      kind: "area",
      combo: "material=mesh",
      quantity: 0,
      unit: "m2",
      amount: 32_000,
    };
    const lines = readCsv(tableCsv(banners, [material], []));
    expect(lines).toEqual([
      ["material", areaPriceColumn],
      ["bache-510", ""],
      ["micro-perforee", ""],
      ["mesh", "32,000"],
    ]);
    expect(readTableCsv(banners, "material;prix_m2\nbache-510;25\n").cells).toEqual([
      { kind: "area", combo: "material=bache-510", quantity: 0, amount: 25_000 },
    ]);
    expect(readTableCsv(banners, "material;prix_m2\nvinyle;25\n").errors).toEqual([
      { line: 2, code: "row" },
    ]);
  });
});
