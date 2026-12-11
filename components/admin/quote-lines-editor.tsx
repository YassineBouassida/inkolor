"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bt } from "@/lib/admin/i18n";
import { saveQuoteLines, type ActionResult } from "@/lib/admin/quote-actions";
import { dinarsInput, formatDinars, parseDinars, quoteTotals } from "@/lib/money";

// The quote's price lines (designation, quantity, unit price HT) with live totals HT / TVA / TTC.
// Prices are typed in dinars ("12,500") and stored in millimes.

type Line = { key: string; designation: string; quantity: string; unitPrice: string };

export function QuoteLinesEditor({
  id,
  lines: initial,
  vatBasisPoints,
}: {
  id: number;
  lines: { designation: string; quantity: number; unitPriceMillimes: number }[];
  vatBasisPoints: number;
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>(() =>
    initial.map((line) => ({
      key: crypto.randomUUID(),
      designation: line.designation,
      quantity: String(line.quantity),
      unitPrice: dinarsInput(line.unitPriceMillimes),
    })),
  );
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const parsed = lines.map((line) => ({
    quantity: Number(line.quantity),
    unitPriceMillimes: parseDinars(line.unitPrice),
  }));
  const valid = lines.every(
    (line, index) =>
      line.designation.trim() !== "" &&
      Number.isInteger(parsed[index].quantity) &&
      parsed[index].quantity >= 1 &&
      parsed[index].unitPriceMillimes !== null,
  );
  const totals = quoteTotals(
    parsed.map((line) => ({
      quantity: Number.isFinite(line.quantity) ? line.quantity : 0,
      unitPriceMillimes: line.unitPriceMillimes ?? 0,
    })),
    vatBasisPoints,
  );
  const update = (key: string, change: Partial<Line>) =>
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...change } : line)),
    );

  function save() {
    if (!valid) {
      setMessage({ ok: false, text: bt("quote.lines.invalid") });
      return;
    }
    startTransition(async () => {
      let result: ActionResult;
      try {
        result = await saveQuoteLines(
          id,
          lines.map(({ designation, quantity, unitPrice }) => ({
            designation,
            quantity,
            unitPrice,
          })),
        );
      } catch {
        result = { ok: false, error: "server" };
      }
      setMessage({
        ok: result.ok,
        text: result.ok
          ? bt("saved")
          : result.error === "invalid"
            ? bt("quote.lines.invalid")
            : bt("saveFailed"),
      });
      if (result.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {lines.length === 0 && <p className="text-sm text-ink-muted">{bt("quote.lines.empty")}</p>}
      <ol className="space-y-3">
        {lines.map((line, index) => {
          const price = parsed[index].unitPriceMillimes;
          const lineTotal =
            price !== null && Number.isFinite(parsed[index].quantity)
              ? formatDinars(price * parsed[index].quantity)
              : "—";
          return (
            <li
              key={line.key}
              className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_80px_140px_auto] sm:items-end sm:border-0 sm:p-0"
            >
              <label className="space-y-1 text-xs text-ink-muted">
                {bt("quote.lines.designation")}
                <Input
                  value={line.designation}
                  maxLength={500}
                  onChange={(event) => update(line.key, { designation: event.target.value })}
                  className="h-10 text-sm text-ink"
                />
              </label>
              <label className="space-y-1 text-xs text-ink-muted">
                {bt("quote.lines.quantity")}
                <Input
                  value={line.quantity}
                  inputMode="numeric"
                  onChange={(event) => update(line.key, { quantity: event.target.value })}
                  className="h-10 text-sm text-ink"
                  dir="ltr"
                />
              </label>
              <label className="space-y-1 text-xs text-ink-muted">
                {bt("quote.lines.unitPrice")}
                <Input
                  value={line.unitPrice}
                  inputMode="decimal"
                  aria-invalid={line.unitPrice !== "" && price === null}
                  onChange={(event) => update(line.key, { unitPrice: event.target.value })}
                  className="h-10 text-sm text-ink aria-invalid:border-destructive"
                  dir="ltr"
                />
              </label>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <span className="text-sm whitespace-nowrap text-ink-soft sm:w-28 sm:text-end">
                  {lineTotal}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-10"
                  aria-label={bt("quote.lines.remove", { position: index + 1 })}
                  onClick={() =>
                    setLines((current) => current.filter((item) => item.key !== line.key))
                  }
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <Button
        type="button"
        variant="outline"
        className="h-10 px-4"
        onClick={() =>
          setLines((current) => [
            ...current,
            { key: crypto.randomUUID(), designation: "", quantity: "1", unitPrice: "" },
          ])
        }
      >
        <Plus className="size-4" aria-hidden />
        {bt("quote.lines.add")}
      </Button>

      <dl className="ms-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t pt-3 text-sm">
        <dt className="text-ink-muted">{bt("quote.lines.totalHt")}</dt>
        <dd className="text-end">{formatDinars(totals.ht)}</dd>
        <dt className="text-ink-muted">{bt("quote.lines.vat", { rate: vatBasisPoints / 100 })}</dt>
        <dd className="text-end">{formatDinars(totals.vat)}</dd>
        <dt className="font-semibold">{bt("quote.lines.totalTtc")}</dt>
        <dd className="text-end font-semibold">{formatDinars(totals.ttc)}</dd>
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={pending} className="h-10 px-5" onClick={save}>
          {bt("save")}
        </Button>
        {message && (
          <p
            role="status"
            className={message.ok ? "text-sm text-emerald-700" : "text-sm text-destructive"}
          >
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}
