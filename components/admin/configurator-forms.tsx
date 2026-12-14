"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Localized } from "@/db/schema";
import {
  saveBoxOptions,
  saveDisplayRanges,
  saveInfoTexts,
  savePrintSettings,
  saveSize,
  setModelEnabled,
  setSizeArchived,
  type ConfiguratorResult,
} from "@/lib/admin/configurator-actions";
import type { Limits, Quantities, RangeRow } from "@/lib/admin/configurator-rules";
import { bt } from "@/lib/admin/i18n";
import { dinarsInput } from "@/lib/money";
import { Field, useSave } from "./settings-forms";

// The Configurateur sections (docs/PLAN.md P2.8): each form saved on its own, like Paramètres.

const number = (data: FormData, key: string) => Number(String(data.get(key) ?? "").trim());
const text = (data: FormData, key: string) => String(data.get(key) ?? "");
const price = (millimes: number | null | undefined) =>
  millimes === null || millimes === undefined ? "" : dinarsInput(millimes);
const dims = ["L", "W", "H"] as const;

/** A model on or off in the configurators. */
export function ModelToggle({ id, name, enabled }: { id: string; name: string; enabled: boolean }) {
  const router = useRouter();
  const [checked, setChecked] = useState(enabled);
  const [pending, startTransition] = useTransition();
  return (
    <Switch
      checked={checked}
      disabled={pending}
      aria-label={bt(checked ? "configurator.toggleOff" : "configurator.toggleOn", { name })}
      onCheckedChange={(next) =>
        startTransition(async () => {
          setChecked(next);
          let result: ConfiguratorResult;
          try {
            result = await setModelEnabled(id, next);
          } catch {
            result = { ok: false, errors: [] };
          }
          if (!result.ok) setChecked(!next);
          router.refresh();
        })
      }
    />
  );
}

export function BoxOptionsForm({
  id,
  limits,
  qty,
}: {
  id: string;
  limits: Limits;
  qty: Quantities;
}) {
  const { run, pending, feedback } = useSave();
  const prefix = `options-${id}`;
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveBoxOptions(id, {
            limits: Object.fromEntries(
              dims.map((key) => [key, [number(data, `${key}min`), number(data, `${key}max`)]]),
            ) as Limits,
            qty: {
              step: number(data, "step"),
              default: number(data, "default"),
              recommended: number(data, "recommended"),
            },
          }),
        );
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{bt("configurator.limits.title")}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          {dims.flatMap((key) =>
            (["min", "max"] as const).map((end) => (
              <Field
                key={`${key}${end}`}
                id={`${prefix}-${key}${end}`}
                label={bt(`configurator.limits.${end}`, { dim: bt(`configurator.limits.${key}`) })}
              >
                <Input
                  id={`${prefix}-${key}${end}`}
                  name={`${key}${end}`}
                  type="number"
                  defaultValue={limits[key][end === "min" ? 0 : 1]}
                  className="h-10"
                />
              </Field>
            )),
          )}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{bt("configurator.qty.title")}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {(["step", "default", "recommended"] as const).map((key) => (
            <Field key={key} id={`${prefix}-${key}`} label={bt(`configurator.qty.${key}`)}>
              <Input
                id={`${prefix}-${key}`}
                name={key}
                type="number"
                defaultValue={qty[key]}
                className="h-10"
              />
            </Field>
          ))}
        </div>
      </fieldset>
      <Button type="submit" disabled={pending} className="h-10 px-4">
        {bt("configurator.saveOptions")}
      </Button>
      {feedback}
    </form>
  );
}

export type SizeRow = {
  id: number | null;
  L: number | "";
  W: number | "";
  H: number | "";
  hint: Localized | null;
  activities: string[];
  white: boolean;
  priceBrown: number | null;
  priceWhite: number | null;
  archived: boolean;
};

/** One standard size: dimensions, prices, white board, hints and activities. */
export function SizeForm({
  modelId,
  size,
  activities,
  whiteBoard,
}: {
  modelId: string;
  size: SizeRow;
  activities: { id: string; label: Localized }[];
  /** The model is also made in white board. */
  whiteBoard: boolean;
}) {
  const { run, pending, feedback } = useSave();
  const router = useRouter();
  const [archiving, startArchive] = useTransition();
  const prefix = `size-${modelId}-${size.id ?? "new"}`;
  const label =
    size.id === null ? bt("configurator.sizes.new") : `${size.L} × ${size.W} × ${size.H}`;

  return (
    <form
      aria-label={bt("configurator.sizes.label", { size: label })}
      className={cn("space-y-3 rounded-lg border p-3", size.archived && "bg-paper opacity-75")}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveSize({
            id: size.id,
            modelId,
            L: number(data, "L"),
            W: number(data, "W"),
            H: number(data, "H"),
            hintFr: text(data, "hintFr"),
            hintAr: text(data, "hintAr"),
            activities: data.getAll("activities").map(String),
            white: data.get("white") === "on",
            priceBrown: text(data, "priceBrown"),
            priceWhite: whiteBoard ? text(data, "priceWhite") : "",
          }),
        );
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        {dims.map((key) => (
          <Field key={key} id={`${prefix}-${key}`} label={bt(`configurator.sizes.${key}`)}>
            <Input
              id={`${prefix}-${key}`}
              name={key}
              type="number"
              required
              defaultValue={size[key]}
              className="h-10 w-20"
            />
          </Field>
        ))}
        <Field id={`${prefix}-priceBrown`} label={bt("configurator.sizes.priceBrown")}>
          <Input
            id={`${prefix}-priceBrown`}
            name="priceBrown"
            inputMode="decimal"
            defaultValue={price(size.priceBrown)}
            className="h-10 w-28"
          />
        </Field>
        {whiteBoard && (
          <Field id={`${prefix}-priceWhite`} label={bt("configurator.sizes.priceWhite")}>
            <Input
              id={`${prefix}-priceWhite`}
              name="priceWhite"
              inputMode="decimal"
              defaultValue={price(size.priceWhite)}
              className="h-10 w-28"
            />
          </Field>
        )}
        <label className="flex h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="white"
            defaultChecked={size.white}
            className="size-4 accent-brand-purple"
          />
          {bt("configurator.sizes.white")}
        </label>
        {size.archived && (
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-ink-muted ring-1 ring-line">
            {bt("configurator.sizes.archived")}
          </span>
        )}
      </div>
      {/* Folded: the sizes stay one compact row each. Closed, its fields are still sent. */}
      <details className="group">
        <summary className="cursor-pointer text-sm font-medium text-brand-purple">
          {bt("configurator.sizes.more")}
          {size.hint?.fr && (
            <span className="ms-2 font-normal text-ink-muted">· {size.hint.fr}</span>
          )}
        </summary>
        <div className="mt-2 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field id={`${prefix}-hintFr`} label={bt("configurator.sizes.hintFr")}>
              <Input
                id={`${prefix}-hintFr`}
                name="hintFr"
                defaultValue={size.hint?.fr ?? ""}
                maxLength={150}
                className="h-10"
              />
            </Field>
            <Field id={`${prefix}-hintAr`} label={bt("configurator.sizes.hintAr")}>
              <Input
                id={`${prefix}-hintAr`}
                name="hintAr"
                dir="rtl"
                defaultValue={size.hint?.ar ?? ""}
                maxLength={150}
                className="h-10"
              />
            </Field>
          </div>
          {activities.length > 0 && (
            <fieldset>
              <legend className="mb-1 text-xs font-semibold text-ink-soft">
                {bt("configurator.sizes.activities")}
              </legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {activities.map((activity) => (
                  <label key={activity.id} className="flex items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      name="activities"
                      value={activity.id}
                      defaultChecked={size.activities.includes(activity.id)}
                      className="size-4 accent-brand-purple"
                    />
                    {activity.label.fr}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending} className="h-9 px-3 text-sm">
          {size.id === null ? bt("configurator.sizes.add") : bt("configurator.sizes.save")}
        </Button>
        {size.id !== null && (
          <Button
            type="button"
            variant="outline"
            disabled={archiving}
            className="h-9 px-3 text-sm"
            onClick={() =>
              startArchive(async () => {
                try {
                  await setSizeArchived(size.id!, !size.archived);
                } finally {
                  router.refresh();
                }
              })
            }
          >
            {bt(size.archived ? "configurator.sizes.restore" : "configurator.sizes.archive")}
          </Button>
        )}
      </div>
      {feedback}
    </form>
  );
}

export function PrintForm({
  values,
}: {
  values: {
    showPrices: boolean;
    perColourFace: number | null;
    smallRunPerColourFace: number | null;
    platePerColourFace: number | null;
    smallRunThreshold: number;
    plateFreeFromQty: number;
  };
}) {
  const { run, pending, feedback } = useSave();
  const prices = ["perColourFace", "smallRunPerColourFace", "platePerColourFace"] as const;
  const counts = ["smallRunThreshold", "plateFreeFromQty"] as const;
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          savePrintSettings({
            showPrices: data.get("showPrices") === "on",
            perColourFace: text(data, "perColourFace"),
            smallRunPerColourFace: text(data, "smallRunPerColourFace"),
            platePerColourFace: text(data, "platePerColourFace"),
            smallRunThreshold: number(data, "smallRunThreshold"),
            plateFreeFromQty: number(data, "plateFreeFromQty"),
          }),
        );
      }}
    >
      <label className="flex items-start gap-2.5">
        <input
          type="checkbox"
          name="showPrices"
          defaultChecked={values.showPrices}
          className="mt-0.5 size-4 accent-brand-purple"
        />
        <span>
          <span className="block text-sm font-semibold">{bt("configurator.print.showPrices")}</span>
          <span className="text-xs text-ink-muted">{bt("configurator.print.showPricesHint")}</span>
        </span>
      </label>
      <p className="text-xs text-ink-muted">{bt("configurator.print.hint")}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {prices.map((key) => (
          <Field key={key} id={`print-${key}`} label={bt(`configurator.print.${key}`)}>
            <Input
              id={`print-${key}`}
              name={key}
              inputMode="decimal"
              defaultValue={price(values[key])}
              className="h-10"
            />
          </Field>
        ))}
        {counts.map((key) => (
          <Field key={key} id={`print-${key}`} label={bt(`configurator.print.${key}`)}>
            <Input
              id={`print-${key}`}
              name={key}
              type="number"
              defaultValue={values[key]}
              className="h-10"
            />
          </Field>
        ))}
      </div>
      <Button type="submit" disabled={pending} className="h-10 px-4">
        {bt("configurator.print.save")}
      </Button>
      {feedback}
    </form>
  );
}

const rangeKeys = [
  "height",
  "width",
  "depth",
  "headerHeight",
  "bottomBand",
  "shelves",
  "lip",
] as const;

export function RangesForm({
  id,
  ranges,
}: {
  id: string;
  ranges: Record<(typeof rangeKeys)[number], RangeRow>;
}) {
  const { run, pending, feedback } = useSave();
  const ends = ["min", "default", "max"] as const;
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveDisplayRanges(
            id,
            Object.fromEntries(
              rangeKeys.map((key) => [
                key,
                Object.fromEntries(ends.map((end) => [end, number(data, `${key}-${end}`)])),
              ]),
            ) as Record<(typeof rangeKeys)[number], RangeRow>,
          ),
        );
      }}
    >
      {/* Phones: the table scrolls in its own box, the page doesn't. */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="mb-2 text-start text-sm font-semibold">
            {bt("configurator.display.ranges.title")}
          </caption>
          <thead>
            <tr className="text-start text-xs text-ink-muted">
              <th scope="col" className="py-1 text-start font-medium">
                <span className="sr-only">{bt("configurator.display.ranges.title")}</span>
              </th>
              {ends.map((end) => (
                <th key={end} scope="col" className="px-1 py-1 text-start font-medium">
                  {bt(`configurator.display.${end}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rangeKeys.map((key) => (
              <tr key={key}>
                <th scope="row" className="py-1 pe-2 text-start font-normal">
                  {bt(`configurator.display.ranges.${key}`)}
                </th>
                {ends.map((end) => (
                  <td key={end} className="px-1 py-1">
                    <Input
                      name={`${key}-${end}`}
                      type="number"
                      aria-label={`${bt(`configurator.display.ranges.${key}`)} · ${bt(`configurator.display.${end}`)}`}
                      defaultValue={ranges[key]?.[end] ?? ""}
                      className="h-9 w-20"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button type="submit" disabled={pending} className="h-10 px-4">
        {bt("configurator.display.save")}
      </Button>
      {feedback}
    </form>
  );
}

const textKeys = ["delais", "livraison", "paiement"] as const;

export function InfoTextsForm({ texts }: { texts: Partial<Record<string, Localized>> }) {
  const { run, pending, feedback } = useSave();
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveInfoTexts(
            Object.fromEntries(
              textKeys.flatMap((key) => [
                [`${key}Fr`, text(data, `${key}Fr`)],
                [`${key}Ar`, text(data, `${key}Ar`)],
              ]),
            ),
          ),
        );
      }}
    >
      <p className="text-xs text-ink-muted">{bt("configurator.texts.hint")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {textKeys.flatMap((key) => {
          const label = bt(`configurator.texts.${key}`);
          return (["fr", "ar"] as const).map((locale) => (
            <Field
              key={`${key}-${locale}`}
              id={`texts-${key}-${locale}`}
              label={bt(`configurator.texts.${locale}`, { label })}
            >
              <Input
                id={`texts-${key}-${locale}`}
                name={`${key}${locale === "fr" ? "Fr" : "Ar"}`}
                dir={locale === "ar" ? "rtl" : undefined}
                // Placeholders from the seed aren't values: an empty field shows nothing.
                defaultValue={
                  texts[key]?.[locale]?.startsWith("[À confirmer")
                    ? ""
                    : (texts[key]?.[locale] ?? "")
                }
                maxLength={500}
                className="h-10"
              />
            </Field>
          ));
        })}
      </div>
      <Button type="submit" disabled={pending} className="h-10 px-4">
        {bt("configurator.texts.save")}
      </Button>
      {feedback}
    </form>
  );
}
