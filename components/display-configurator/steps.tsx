"use client";

import { useId, useMemo, useState } from "react";
import { Download, Minus, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { ArtworkPanel, type ArtworkFace, type ArtworkState } from "@/components/box/box-artwork";
import { boards } from "@/components/box/box-mesh";
import { Step } from "@/components/configurator/step";
import { ContactFields } from "@/components/quote/contact-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  adviceFor,
  displayFaces,
  maxQuantity,
  maxSpacing,
  minShelfGap,
  type DisplayFace,
  type Range,
} from "@/lib/display/config";
import { faceOutlines, shelfHeights } from "@/lib/display/geometry";
import { localized } from "@/lib/localized";
import { whatsappHref } from "@/lib/shop";
import { useDisplay } from "./store";

// The floor display's eight steps (docs/SUR-MESURE.md §4). Sizes in cm, as the customer
// measures; every change goes through normalizeDisplay (lib/display/config.ts).

export const sizeText = (c: { height: number; width: number; depth: number }) =>
  `⁨${c.height} × ${c.width} × ${c.depth} cm⁩`;

const spacingModes: ("auto" | "manual")[] = ["auto", "manual"];
const tilts: ("flat" | "tilted")[] = ["flat", "tilted"];

const cardClass = (checked: boolean) =>
  cn(
    "relative flex cursor-pointer flex-col gap-0.5 rounded-xl border p-3 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand-purple",
    checked
      ? "border-brand-purple bg-purple-tint ring-1 ring-brand-purple"
      : "border-line hover:border-line-strong",
  );

/** A size: a slider, and a number to type (checked when the field is left). */
function RangeField({
  label,
  value,
  range,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  range: Pick<Range, "min" | "max">;
  /** Centimetres unless given ("" for a count). */
  unit?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const t = useTranslations("DisplayConfigurator");
  const suffix = unit ?? t("cm");
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    if (typed !== null && typed.trim() !== "") onChange(Number(typed));
    setTyped(null);
  };
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`${id}-number`} className="text-sm font-semibold">
          {label}
        </label>
        <span className="flex items-center gap-1.5 text-sm text-ink-soft">
          <Input
            id={`${id}-number`}
            type="number"
            inputMode="numeric"
            min={range.min}
            max={range.max}
            value={typed ?? String(value)}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
              }
            }}
            className="h-9 w-20 border-line-strong bg-white text-end"
            dir="ltr"
          />
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={1}
        value={value}
        aria-label={label}
        aria-valuetext={suffix ? `${value} ${suffix}` : String(value)}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-brand-purple"
      />
    </div>
  );
}

function Choice<T extends string>({
  legend,
  options,
  value,
  onChange,
  label,
  hint,
  columns = 2,
}: {
  legend: string;
  options: T[];
  value: T;
  onChange: (value: T) => void;
  label: (option: T) => string;
  hint?: (option: T) => string | undefined;
  /** 1: one per row, for choices with a hint (the steps column is narrow). */
  columns?: 1 | 2 | 3;
}) {
  const id = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div
        className={cn(
          "grid gap-2.5",
          columns === 3 && "sm:grid-cols-3",
          columns === 2 && "sm:grid-cols-2",
        )}
      >
        {options.map((option) => (
          <label key={option} className={cardClass(value === option)}>
            <input
              type="radio"
              name={id}
              checked={value === option}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            <span className="font-semibold">{label(option)}</span>
            {hint?.(option) && <span className="text-[13px] text-ink-soft">{hint(option)}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SizeStep() {
  const t = useTranslations("DisplayConfigurator.steps.size");
  const catalog = useDisplay((state) => state.catalog);
  const config = useDisplay((state) => state.config);
  const update = useDisplay((state) => state.update);
  const { ranges } = catalog;

  return (
    <Step n={1} title={t("title")} summary={sizeText(config)}>
      <p className="mb-4 text-sm text-ink-soft">{t("intro")}</p>
      <div className="space-y-4">
        <RangeField
          label={t("height")}
          value={config.height}
          range={ranges.height}
          onChange={(height) => update({ height })}
        />
        <RangeField
          label={t("width")}
          value={config.width}
          range={ranges.width}
          onChange={(width) => update({ width })}
        />
        <RangeField
          label={t("depth")}
          value={config.depth}
          range={ranges.depth}
          onChange={(depth) => update({ depth })}
        />
        <Choice
          legend={t("headerShape")}
          options={catalog.headerShapes}
          value={config.header.shape}
          onChange={(shape) => update({ header: { ...config.header, shape } })}
          label={(option) => t(`headerShapes.${option}`)}
        />
        <RangeField
          label={t("headerHeight")}
          value={config.header.height}
          range={ranges.headerHeight}
          onChange={(height) => update({ header: { ...config.header, height } })}
        />
        <Choice
          legend={t("sideTop")}
          options={catalog.sideTops}
          value={config.sideTop}
          onChange={(sideTop) => update({ sideTop })}
          label={(option) => t(`sideTops.${option}`)}
          columns={3}
        />
        <RangeField
          label={t("band")}
          value={config.band}
          range={ranges.bottomBand}
          onChange={(band) => update({ band })}
        />
      </div>
    </Step>
  );
}

export function ShelvesStep() {
  const t = useTranslations("DisplayConfigurator.steps.shelves");
  const tc = useTranslations("DisplayConfigurator");
  const catalog = useDisplay((state) => state.catalog);
  const config = useDisplay((state) => state.config);
  const update = useDisplay((state) => state.update);
  const { shelves } = config;
  const heights = shelfHeights(config).map((mm) => Math.round(mm / 10));

  return (
    <Step n={2} title={t("title")} summary={tc("chips.shelves", { count: shelves.count })}>
      <div className="space-y-4">
        <RangeField
          label={t("count")}
          value={shelves.count}
          range={catalog.ranges.shelves}
          unit=""
          onChange={(count) => update({ shelves: { ...shelves, count } })}
        />
        <Choice
          legend={t("spacing")}
          options={spacingModes}
          value={shelves.spacing === null ? "auto" : "manual"}
          onChange={(mode) =>
            update({
              shelves: { ...shelves, spacing: mode === "auto" ? null : maxSpacing(config) },
            })
          }
          label={(option) => t(option)}
        />
        {shelves.spacing !== null && (
          <RangeField
            label={t("spacingValue")}
            value={shelves.spacing}
            range={{ min: minShelfGap, max: maxSpacing(config) }}
            onChange={(spacing) => update({ shelves: { ...shelves, spacing } })}
          />
        )}
        <p className="text-[13px] text-ink-muted">
          {t("heights", { list: `⁨${heights.join(" · ")}⁩` })}
        </p>
        <RangeField
          label={t("lip")}
          value={shelves.lip}
          range={catalog.ranges.lip}
          onChange={(lip) => update({ shelves: { ...shelves, lip } })}
        />
        <Choice
          legend={t("tilt")}
          options={tilts}
          value={shelves.tilted ? "tilted" : "flat"}
          onChange={(tilt) => update({ shelves: { ...shelves, tilted: tilt === "tilted" } })}
          label={(option) => t(option)}
        />
      </div>
    </Step>
  );
}

export function BaseStep() {
  const t = useTranslations("DisplayConfigurator.steps.base");
  const catalog = useDisplay((state) => state.catalog);
  const base = useDisplay((state) => state.config.base);
  const update = useDisplay((state) => state.update);
  return (
    <Step n={3} title={t("title")} summary={t(`options.${base}.label`)}>
      <Choice
        legend={t("title")}
        options={catalog.bases}
        value={base}
        onChange={(value) => update({ base: value })}
        label={(option) => t(`options.${option}.label`)}
        hint={(option) => t(`options.${option}.hint`)}
        columns={1}
      />
    </Step>
  );
}

export function LoadStep() {
  const t = useTranslations("DisplayConfigurator.steps.load");
  const id = useId();
  const catalog = useDisplay((state) => state.catalog);
  const load = useDisplay((state) => state.config.load);
  const update = useDisplay((state) => state.update);
  const advice = load === null ? null : adviceFor(catalog, load);
  const adviceKey = `advice.${advice}` as "advice.sur-devis";

  return (
    <Step n={4} title={t("title")} summary={load === null ? undefined : `${load} kg`}>
      <p className="mb-3 text-sm text-ink-soft">{t("intro")}</p>
      <label htmlFor={`${id}-kg`} className="text-sm font-semibold">
        {t("label")}
      </label>
      <div className="mt-1 flex items-center gap-2">
        <Input
          id={`${id}-kg`}
          type="number"
          inputMode="decimal"
          min={0}
          max={500}
          value={load ?? ""}
          onChange={(event) =>
            update({ load: event.target.value === "" ? null : Number(event.target.value) })
          }
          aria-describedby={`${id}-advice`}
          className="h-10 w-28 border-line-strong bg-white"
          dir="ltr"
        />
        <span className="text-sm text-ink-soft">{t("unit")}</span>
      </div>
      <p
        id={`${id}-advice`}
        role="status"
        className={cn(
          "mt-3 rounded-lg px-3 py-2 text-sm",
          advice ? "bg-purple-tint text-brand-purple" : "text-ink-muted",
        )}
      >
        {advice && t.has(adviceKey) ? t(adviceKey) : t("none")}
      </p>
    </Step>
  );
}

export function ColorStep() {
  const t = useTranslations("DisplayConfigurator.steps.color");
  const catalog = useDisplay((state) => state.catalog);
  const color = useDisplay((state) => state.config.color);
  const update = useDisplay((state) => state.update);
  const id = useId();
  return (
    <Step n={5} title={t("title")} summary={t(`options.${color}`)}>
      <fieldset>
        <legend className="sr-only">{t("title")}</legend>
        <div className="grid gap-2.5">
          {catalog.colors.map((option) => (
            <label key={option} className={cn(cardClass(color === option), "flex-row gap-3")}>
              <input
                type="radio"
                name={id}
                checked={color === option}
                onChange={() => update({ color: option })}
                className="sr-only"
              />
              <span
                aria-hidden
                className="size-9 shrink-0 rounded-md ring-1 ring-black/10"
                style={{
                  background:
                    option === "quadri"
                      ? "conic-gradient(#00a3e0, #e6007e, #ffe600, #1e1a21, #00a3e0)"
                      : boards[option].outside,
                }}
              />
              <span className="flex flex-col">
                <span className="font-semibold">{t(`options.${option}`)}</span>
                <span className="text-[13px] text-ink-soft">{t(`hints.${option}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </Step>
  );
}

export function ArtworkStep() {
  const t = useTranslations("DisplayConfigurator.steps.artwork");
  const tf = useTranslations("DisplayConfigurator.faces");
  const catalog = useDisplay((state) => state.catalog);
  const config = useDisplay((state) => state.config);
  const items = useDisplay((state) => state.items);
  const setItems = useDisplay((state) => state.setItems);
  const active = useDisplay((state) => state.active);
  const setActive = useDisplay((state) => state.setActive);
  const outlines = useMemo(() => faceOutlines(config), [config]);
  const faces: ArtworkFace<DisplayFace>[] = displayFaces.map((face) => {
    const { outline, w, h } = outlines[face];
    return {
      face,
      name: tf(face),
      side: "outside",
      w,
      h,
      ...(outline.length > 4 || face.startsWith("cote") ? { outline } : {}),
    };
  });
  const value: ArtworkState<DisplayFace> = { zones: displayFaces, items };
  const color = boards[config.color === "brun" ? "brun" : "blanc"];
  const uploaded = displayFaces.filter((face) => items[face]).length;

  async function download(face: DisplayFace) {
    // pdf-lib only now, in this browser: nothing loaded until a template is asked for.
    const { faceTemplate } = await import("@/lib/display/template");
    const bytes = await faceTemplate({
      outline: outlines[face].outline,
      name: tf(face),
      subtitle: `${localized(catalog.name, "fr")} ${config.height} × ${config.width} × ${config.depth} cm`,
    });
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `gabarit-${face}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <Step
      n={6}
      title={t("title")}
      summary={uploaded > 0 ? `${uploaded} / ${faces.length}` : undefined}
    >
      <p className="mb-3 text-sm text-ink-soft">{t("intro")}</p>
      <ArtworkPanel
        faces={faces}
        colors={{ outside: color.outside, inside: color.inside }}
        value={value}
        onChange={(change) =>
          setItems((current) => change({ zones: displayFaces, items: current }).items)
        }
        active={active}
        onActiveChange={setActive}
        mode="files"
      />
      <div className="mt-4">
        <p className="text-sm font-semibold">{t("templates")}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {displayFaces.map((face) => (
            <li key={face}>
              <Button
                type="button"
                variant="outline"
                className="h-8 gap-1.5 px-2.5 text-[13px]"
                onClick={() => void download(face)}
              >
                <Download className="size-3.5" aria-hidden />
                {t("template", { face: tf(face) })}
              </Button>
            </li>
          ))}
        </ul>
      </div>
      {uploaded > 0 && <p className="mt-3 text-xs text-ink-muted">{t("local")}</p>}
    </Step>
  );
}

export function QuantityStep() {
  const t = useTranslations("DisplayConfigurator.steps.quantity");
  const tc = useTranslations("DisplayConfigurator");
  const id = useId();
  const qty = useDisplay((state) => state.config.qty);
  const update = useDisplay((state) => state.update);
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    if (typed !== null && typed.trim() !== "") update({ qty: Number(typed) });
    setTyped(null);
  };

  return (
    <Step n={7} title={t("title")} summary={tc("chips.pieces", { count: qty })}>
      <label htmlFor={`${id}-qty`} className="sr-only">
        {t("label")}
      </label>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11"
          aria-label={t("less")}
          disabled={qty <= 1}
          onClick={() => update({ qty: qty - 1 })}
        >
          <Minus className="size-4" aria-hidden />
        </Button>
        <Input
          id={`${id}-qty`}
          type="number"
          inputMode="numeric"
          min={1}
          max={maxQuantity}
          value={typed ?? String(qty)}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            }
          }}
          className="h-11 w-28 border-line-strong bg-white text-center text-lg font-semibold"
          dir="ltr"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11"
          aria-label={t("more")}
          disabled={qty >= maxQuantity}
          onClick={() => update({ qty: qty + 1 })}
        >
          <Plus className="size-4" aria-hidden />
        </Button>
      </div>
    </Step>
  );
}

export function ContactStep({ whatsapp }: { whatsapp: string }) {
  const t = useTranslations("DisplayConfigurator.steps.contact");
  const tc = useTranslations("DisplayConfigurator");
  const tcolor = useTranslations("DisplayConfigurator.steps.color");
  const locale = useLocale();
  const id = useId();
  const catalog = useDisplay((state) => state.catalog);
  const config = useDisplay((state) => state.config);
  const message = () =>
    tc("whatsapp", {
      size: sizeText(config),
      shelves: config.shelves.count,
      color: tcolor(`options.${config.color}`),
      qty: config.qty,
      url: window.location.href,
    });
  const fieldClass = "h-11 border-line-strong bg-white px-3 text-base";

  return (
    <Step n={8} title={t("title")}>
      {/* Sent to the shop in P2.7 (docs/PLAN.md): until then, WhatsApp carries the configuration. */}
      <form className="relative space-y-4" onSubmit={(event) => event.preventDefault()}>
        <ContactFields idPrefix={`${id}-contact`} errors={[]} company />
        <div className="flex flex-wrap gap-4">
          <div className="min-w-0 flex-[1_1_200px] space-y-1.5">
            <label htmlFor={`${id}-city`} className="block text-sm font-semibold">
              {t("city")}
            </label>
            <Input
              id={`${id}-city`}
              name="city"
              autoComplete="address-level2"
              maxLength={100}
              className={fieldClass}
            />
          </div>
          <div className="min-w-0 flex-[1_1_200px] space-y-1.5">
            <label htmlFor={`${id}-address`} className="block text-sm font-semibold">
              {t("address")}
            </label>
            <Input
              id={`${id}-address`}
              name="address"
              autoComplete="street-address"
              maxLength={300}
              className={fieldClass}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-message`} className="block text-sm font-semibold">
            {t("message")}
          </label>
          <textarea
            id={`${id}-message`}
            name="message"
            rows={4}
            maxLength={5000}
            placeholder={t("messagePlaceholder")}
            className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>

        <Summary />

        <Button type="submit" disabled className="h-12 w-full text-base font-semibold">
          {t("send")}
        </Button>
        <p className="text-[13px] text-ink-soft">{t("sendSoon")}</p>
        <a
          href={whatsappHref(whatsapp)}
          onClick={(event) => {
            event.currentTarget.href = whatsappHref(whatsapp, message());
          }}
          className="block text-center text-[15px] font-semibold text-brand-purple underline"
        >
          {t("whatsapp")}
        </a>
      </form>
      <p className="mt-5 border-t pt-4 text-[13px] text-ink-soft">
        {t("check", { name: localized(catalog.name, locale) })}
      </p>
    </Step>
  );
}

export function Summary() {
  const t = useTranslations("DisplayConfigurator.summary");
  const tc = useTranslations("DisplayConfigurator");
  const ts = useTranslations("DisplayConfigurator.steps");
  const config = useDisplay((state) => state.config);
  const items = useDisplay((state) => state.items);
  const rows: [string, string][] = [
    [t("size"), sizeText(config)],
    [
      t("shelves"),
      `${tc("chips.shelves", { count: config.shelves.count })} · ${ts(config.shelves.tilted ? "shelves.tilted" : "shelves.flat")}`,
    ],
    [t("base"), ts(`base.options.${config.base}.label`)],
    [t("color"), ts(`color.options.${config.color}`)],
    [t("artwork"), `${displayFaces.filter((face) => items[face]).length} / ${displayFaces.length}`],
    [t("quantity"), `× ${config.qty}`],
  ];
  return (
    <section aria-label={t("title")} className="rounded-xl bg-paper p-4 text-sm">
      <dl className="space-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="text-end font-medium">{value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t pt-1.5 text-base">
          <dt className="font-semibold">{t("price")}</dt>
          <dd className="font-bold text-brand-purple" data-testid="total-ttc">
            {tc("onQuote")}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-[13px] text-ink-muted">{tc("priceNote")}</p>
    </section>
  );
}
