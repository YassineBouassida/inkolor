"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Upload } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/admin/ui";
import { bt } from "@/lib/admin/i18n";
import { savePrices, type PricesResult } from "@/lib/admin/price-actions";
import { readTableCsv, tableCsv, type CsvError } from "@/lib/admin/price-csv";
import {
  checkGridValues,
  checkRow,
  expressCombo,
  gridCombo,
  maxAmount,
  maxPercent,
  splitCombo,
  suggestedRows,
  type KeyColumn,
  type PriceLayout,
  type Unit,
} from "@/lib/admin/price-layout";
import { dinarsInput, parseDinars, parsePercent, percentInput } from "@/lib/money";
import type { PriceRow } from "@/lib/pricing/price";

// The price table of one product (docs/PLAN.md P3.2): the grid (or the materials), the add-ons
// and express, edited together and saved in one go. A CSV import fills the cells here first, in
// yellow, so the shop checks them before saving. An empty cell is "Sur devis" on the site.

const fieldClass =
  "rounded-lg border border-line-strong bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const pageSize = 100;
const maxFileBytes = 2 * 1024 * 1024;
const maxAddedRows = 500;

type Kind = PriceRow["kind"];
const cellKey = (kind: Kind, combo: string, quantity: number) => `${kind}|${combo}|${quantity}`;
function parseKey(key: string) {
  const [kind, combo, quantity] = key.split("|");
  return { kind: kind as Kind, combo, quantity: Number(quantity) };
}

/** A cell's text as an amount: null when empty, NaN when it can't be read. */
function amountOf(text: string | undefined, unit: Unit) {
  const clean = (text ?? "").trim();
  if (clean === "") return null;
  const value = unit === "percent" ? parsePercent(clean) : parseDinars(clean);
  const limit = unit === "percent" ? maxPercent : maxAmount;
  return value !== null && value >= 0 && value <= limit ? value : NaN;
}

const textOf = (row: PriceRow) =>
  row.unit === "percent" ? percentInput(row.amount) : dinarsInput(row.amount);

const valueLabel = (column: KeyColumn, value: string) =>
  value === ""
    ? bt("prices.grid.empty")
    : (column.choices?.find((choice) => choice.value === value)?.label ?? value);

export function PriceEditor({
  productId,
  slug,
  layout,
  rows,
}: {
  productId: number;
  slug: string;
  layout: PriceLayout;
  rows: PriceRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Saved rows that still fit the product; the others are dropped on the next save.
  const valid = useMemo(() => rows.filter((row) => checkRow(layout, row)), [layout, rows]);
  const orphans = rows.length - valid.length;
  const initial = useMemo(() => {
    const texts: Record<string, string> = {};
    const units: Record<string, Unit> = {};
    for (const row of valid) {
      texts[cellKey(row.kind, row.combo, row.quantity)] = textOf(row);
      if (row.kind === "addon") units[row.combo] = row.unit;
    }
    return { texts, units };
  }, [valid]);
  const [baseline, setBaseline] = useState(initial);
  const [texts, setTexts] = useState(initial.texts);
  const [units, setUnits] = useState(initial.units);
  const [orphansLeft, setOrphansLeft] = useState(orphans);

  const unitOf = (key: string): Unit => {
    const { kind, combo } = parseKey(key);
    if (kind === "grid") return "tier";
    if (kind === "area") return "m2";
    return combo === expressCombo ? "percent" : (units[combo] ?? "piece");
  };
  const baselineUnit = (combo: string) => baseline.units[combo] ?? "piece";

  // Cells that differ from what's saved (yellow), and those that can't be read (red).
  const keys = new Set([...Object.keys(texts), ...Object.keys(baseline.texts)]);
  const changed = new Set<string>();
  const invalid = new Set<string>();
  for (const key of keys) {
    const unit = unitOf(key);
    const now = amountOf(texts[key], unit);
    if (Number.isNaN(now)) invalid.add(key);
    const { kind, combo } = parseKey(key);
    const before = amountOf(
      baseline.texts[key],
      kind === "addon" && combo !== expressCombo ? baselineUnit(combo) : unit,
    );
    const unitMoved = kind === "addon" && now !== null && unit !== baselineUnit(combo);
    if (!Object.is(now, before) || unitMoved) changed.add(key);
  }
  const changes = changed.size + orphansLeft;

  // Leaving with unsaved prices asks first.
  useEffect(() => {
    if (changes === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes]);

  // The grid's rows: every combination when they can be listed, else the saved ones and those
  // the shop adds; filtered, shown a page at a time.
  const columns = useMemo(() => (layout.mode === "grid" ? layout.columns : []), [layout]);
  const suggested = useMemo(
    () => (layout.mode === "grid" ? suggestedRows(layout.columns) : null),
    [layout],
  );
  const [added, setAdded] = useState<string[][]>([]);
  const gridRows = useMemo(() => {
    const seen = new Set<string>();
    const list: string[][] = [];
    const saved = valid
      .filter((row) => row.kind === "grid")
      .map((row) => splitCombo(columns, row.combo))
      .filter((values): values is string[] => values !== null)
      .sort((a, b) => a.join("|").localeCompare(b.join("|"), "fr", { numeric: true }));
    for (const values of [...(suggested ?? []), ...saved, ...added]) {
      const combo = gridCombo(columns, values);
      if (seen.has(combo)) continue;
      seen.add(combo);
      list.push(values);
    }
    return list;
  }, [columns, suggested, valid, added]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const filtered = gridRows.filter((values) =>
    columns.every(
      (column, index) => filters[column.key] === undefined || values[index] === filters[column.key],
    ),
  );
  const [limit, setLimit] = useState(pageSize);

  const setText = (key: string, text: string) =>
    setTexts((current) => ({ ...current, [key]: text }));

  function save() {
    if (invalid.size > 0) {
      setMessage({ ok: false, text: bt("prices.invalidCells") });
      return;
    }
    const next: PriceRow[] = [];
    for (const [key, text] of Object.entries(texts)) {
      const unit = unitOf(key);
      const amount = amountOf(text, unit);
      if (amount === null || Number.isNaN(amount)) continue;
      next.push({ ...parseKey(key), unit, amount });
    }
    startTransition(async () => {
      let result: PricesResult;
      try {
        result = await savePrices(productId, next);
      } catch {
        result = { ok: false, error: bt("prices.errors.failed") };
      }
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      setBaseline({ texts, units });
      setOrphansLeft(0);
      setMessage({
        ok: true,
        text: bt("prices.savedSummary", {
          added: result.added,
          changed: result.changed,
          removed: result.removed,
        }),
      });
      router.refresh();
    });
  }

  function discard() {
    setTexts(baseline.texts);
    setUnits(baseline.units);
    setAdded([]);
    setMessage(null);
  }

  // CSV: the saved table out, a file's cells in (to check, then save).
  const file = useRef<HTMLInputElement>(null);
  const [csvErrors, setCsvErrors] = useState<CsvError[]>([]);
  function exportCsv() {
    const blob = new Blob([tableCsv(layout, valid, gridRows)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `prix-${slug}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  async function importCsv(picked: File | undefined) {
    if (file.current) file.current.value = "";
    if (!picked) return;
    setCsvErrors([]);
    if (picked.size > maxFileBytes) {
      setMessage({ ok: false, text: bt("prices.csv.tooBig") });
      return;
    }
    const { cells, errors } = readTableCsv(layout, await picked.text());
    if (errors.length > 0) {
      setCsvErrors(errors);
      setMessage({ ok: false, text: bt("prices.csv.failed") });
      return;
    }
    setTexts((current) => {
      const next = { ...current };
      for (const cell of cells) {
        const key = cellKey(cell.kind, cell.combo, cell.quantity);
        if (cell.amount === null) delete next[key];
        else next[key] = dinarsInput(cell.amount);
      }
      return next;
    });
    if (layout.mode === "grid") {
      setAdded((current) => [
        ...current,
        ...cells
          .filter((cell) => cell.kind === "grid")
          .map((cell) => splitCombo(columns, cell.combo))
          .filter((values): values is string[] => values !== null),
      ]);
    }
    setMessage({ ok: true, text: bt("prices.csv.read", { count: cells.length }) });
  }

  const cellInput = (key: string, label: string, className?: string) => (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid.has(key) || undefined}
      value={texts[key] ?? ""}
      onChange={(event) => setText(key, event.target.value)}
      className={cn(
        fieldClass,
        "h-9 w-24 text-end tabular-nums",
        changed.has(key) && "border-amber-400 bg-amber-50",
        invalid.has(key) && "border-destructive bg-destructive/5",
        className,
      )}
    />
  );

  return (
    <div className="space-y-4 pb-24">
      {orphansLeft > 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {bt("prices.orphans", { count: orphansLeft })}
        </p>
      )}

      <Card title={layout.mode === "grid" ? bt("prices.grid.title") : bt("prices.area.title")}>
        <p className="mb-3 text-sm text-ink-muted">
          {layout.mode === "grid" ? bt("prices.grid.hint") : bt("prices.area.hint")}
        </p>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="h-10" onClick={exportCsv}>
            <Download className="size-4" aria-hidden />
            {bt("prices.csv.export")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10"
            onClick={() => file.current?.click()}
          >
            <Upload className="size-4" aria-hidden />
            {bt("prices.csv.import")}
          </Button>
          <input
            ref={file}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            data-testid="price-csv"
            onChange={(event) => importCsv(event.target.files?.[0])}
          />
        </div>
        <p className="mb-4 text-xs text-ink-muted">{bt("prices.csv.hint")}</p>
        {csvErrors.length > 0 && (
          <ul
            role="alert"
            className="mb-4 space-y-1 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            {csvErrors.slice(0, 10).map((error) => (
              <li key={`${error.line}-${error.code}`}>
                {bt(`prices.csv.errors.${error.code}`, { line: error.line })}
              </li>
            ))}
            {csvErrors.length > 10 && (
              <li>{bt("prices.csv.more", { count: csvErrors.length - 10 })}</li>
            )}
          </ul>
        )}

        {layout.mode === "area" ? (
          <ul className="divide-y">
            {(layout.material.choices ?? []).map((choice) => {
              const key = cellKey("area", `${layout.material.key}=${choice.value}`, 0);
              return (
                <li key={key} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-sm font-medium">{choice.label}</span>
                  <span className="flex items-center gap-2 text-sm text-ink-muted">
                    {cellInput(key, bt("prices.area.cell", { material: choice.label }))}
                    {bt("prices.area.perM2")}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <>
            {suggested === null && (
              <AddRows
                columns={columns}
                onAdd={(list) => setAdded((current) => [...current, ...list])}
              />
            )}
            {gridRows.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {columns.map((column, index) => {
                  const values = [...new Set(gridRows.map((row) => row[index]))];
                  if (values.length < 2) return null;
                  return (
                    <select
                      key={column.key}
                      aria-label={bt("prices.grid.filter", { label: column.label })}
                      value={filters[column.key] ?? "*"}
                      onChange={(event) => {
                        const value = event.target.value;
                        setFilters((current) => {
                          const next = { ...current };
                          if (value === "*") delete next[column.key];
                          else next[column.key] = value;
                          return next;
                        });
                        setLimit(pageSize);
                      }}
                      className={cn(fieldClass, "h-9 max-w-48")}
                    >
                      <option value="*">
                        {column.label} : {bt("prices.grid.all")}
                      </option>
                      {values.map((value) => (
                        <option key={value} value={value}>
                          {valueLabel(column, value)}
                        </option>
                      ))}
                    </select>
                  );
                })}
              </div>
            )}
            {gridRows.length === 0 ? (
              <p className="text-sm text-ink-muted">{bt("prices.grid.noRows")}</p>
            ) : filtered.length === 0 ? (
              <p className="text-sm text-ink-muted">{bt("prices.grid.noMatch")}</p>
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
                <table className="w-full border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr className="text-start text-xs text-ink-muted">
                      {/* One column for the combination, kept in view while the tiers scroll. */}
                      <th
                        scope="col"
                        className="sticky inset-s-0 z-1 bg-white pe-3 pb-2 text-start font-medium"
                      >
                        {columns.map((column) => column.label).join(" · ")}
                      </th>
                      {layout.tiers.map((tier) => (
                        <th key={tier} scope="col" className="px-1 pb-2 text-end font-medium">
                          {bt("prices.grid.tier", { tier })}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, limit).map((values) => {
                      const combo = gridCombo(columns, values);
                      const label = columns
                        .map((column, index) => valueLabel(column, values[index]))
                        .join(" · ");
                      return (
                        <tr key={combo} className="align-middle">
                          <th
                            scope="row"
                            className="sticky inset-s-0 z-1 w-40 min-w-40 border-t bg-white py-1.5 pe-3 text-start text-xs leading-snug font-normal sm:w-72 sm:min-w-72 sm:text-sm"
                          >
                            {label}
                          </th>
                          {layout.tiers.map((tier) => (
                            <td key={tier} className="border-t px-1 py-1 text-end">
                              {cellInput(
                                cellKey("grid", combo, tier),
                                bt("prices.grid.cell", { tier, row: label }),
                              )}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {filtered.length > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                {bt("prices.grid.shown", {
                  shown: Math.min(limit, filtered.length),
                  total: filtered.length,
                })}
                {filtered.length > limit && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9"
                    onClick={() => setLimit((current) => current + pageSize)}
                  >
                    {bt("prices.grid.showMore", {
                      count: Math.min(pageSize, filtered.length - limit),
                    })}
                  </Button>
                )}
              </p>
            )}
          </>
        )}
      </Card>

      <Card title={bt("prices.addons.title")}>
        <p className="mb-3 text-sm text-ink-muted">{bt("prices.addons.hint")}</p>
        {layout.addons.length === 0 ? (
          <p className="text-sm text-ink-muted">{bt("prices.addons.none")}</p>
        ) : (
          <ul className="divide-y">
            {layout.addons.map((addon) => {
              const combo = `${addon.field}=${addon.option}`;
              const key = cellKey("addon", combo, 0);
              const name = `${addon.fieldLabel} : ${addon.label}`;
              return (
                <li key={combo} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-sm font-medium">{name}</span>
                  <span className="flex items-center gap-2">
                    <select
                      aria-label={bt("prices.addons.unitLabel", { option: name })}
                      value={units[combo] ?? "piece"}
                      onChange={(event) =>
                        setUnits((current) => ({ ...current, [combo]: event.target.value as Unit }))
                      }
                      className={cn(fieldClass, "h-9")}
                    >
                      {layout.units.map((unit) => (
                        <option key={unit} value={unit}>
                          {bt(`prices.units.${unit}`)}
                        </option>
                      ))}
                    </select>
                    {cellInput(key, bt("prices.addons.amountLabel", { option: name }))}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {layout.express && (
        <Card title={bt("prices.express.title")}>
          <p className="mb-3 text-sm text-ink-muted">{bt("prices.express.hint")}</p>
          <label className="flex items-center gap-2 text-sm font-medium">
            {bt("prices.express.label")}
            {cellInput(cellKey("addon", expressCombo, 0), bt("prices.express.label"))}
            <span className="text-ink-muted">%</span>
          </label>
        </Card>
      )}

      {/* The save bar stays in view while the shop scrolls the grid. */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <span className="text-sm font-medium" aria-live="polite">
          {bt("prices.changes", { count: changes })}
        </span>
        <div className="ms-auto flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={pending || changes === 0}
            onClick={discard}
          >
            {bt("prices.discard")}
          </Button>
          <Button
            type="button"
            className="h-10 px-5"
            disabled={pending || changes === 0}
            onClick={save}
          >
            {bt("prices.save")}
          </Button>
        </div>
        {message && (
          <p
            role="status"
            className={cn(
              "basis-full text-sm",
              message.ok ? "text-emerald-700" : "text-destructive",
            )}
          >
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}

/** For grids that can't be listed (a number among the keys): the shop adds the rows it sells. */
function AddRows({ columns, onAdd }: { columns: KeyColumn[]; onAdd: (rows: string[][]) => void }) {
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);

  function add() {
    const lists = columns.map((column) =>
      column.choices
        ? (picked[column.key] ?? [])
        : (numbers[column.key] ?? "").split(/[,;\s]+/).filter(Boolean),
    );
    const count = lists.reduce((total, list) => total * list.length, 1);
    if (count > maxAddedRows) {
      setNote(bt("prices.add.tooMany", { count }));
      return;
    }
    let rows: string[][] = [[]];
    for (const list of lists) rows = rows.flatMap((row) => list.map((value) => [...row, value]));
    const valid = rows.filter((row) => checkGridValues(columns, row));
    setNote(
      valid.length > 0
        ? bt("prices.add.added", { count: valid.length })
        : bt("prices.add.noneValid"),
    );
    if (valid.length > 0) onAdd(valid);
  }

  return (
    <details className="mb-4 rounded-lg border bg-paper/40 px-4 py-3">
      <summary className="cursor-pointer text-sm font-semibold">{bt("prices.add.title")}</summary>
      <p className="mt-2 text-sm text-ink-muted">{bt("prices.add.hint")}</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {columns.map((column) => (
          <fieldset key={column.key} className="space-y-1.5">
            <legend className="mb-1 text-sm font-medium">{column.label}</legend>
            {column.choices ? (
              [
                ...column.choices,
                ...(column.canBeEmpty ? [{ value: "", label: bt("prices.grid.empty") }] : []),
              ].map((choice) => (
                <label key={choice.value} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-brand-purple"
                    checked={(picked[column.key] ?? []).includes(choice.value)}
                    onChange={(event) =>
                      setPicked((current) => {
                        const list = current[column.key] ?? [];
                        return {
                          ...current,
                          [column.key]: event.target.checked
                            ? [...list, choice.value]
                            : list.filter((value) => value !== choice.value),
                        };
                      })
                    }
                  />
                  {choice.label}
                </label>
              ))
            ) : (
              <input
                type="text"
                inputMode="numeric"
                aria-label={bt("prices.add.numbers", {
                  label: column.label,
                  min: column.range?.min ?? 0,
                  max: column.range?.max ?? 0,
                })}
                placeholder="8, 12, 16"
                value={numbers[column.key] ?? ""}
                onChange={(event) =>
                  setNumbers((current) => ({ ...current, [column.key]: event.target.value }))
                }
                className={cn(fieldClass, "h-9 w-full")}
              />
            )}
          </fieldset>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className="h-10" onClick={add}>
          {bt("prices.add.submit")}
        </Button>
        {note && (
          <p role="status" className="text-sm text-ink-soft">
            {note}
          </p>
        )}
      </div>
    </details>
  );
}
