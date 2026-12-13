"use client";

import { useId, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clampDim, isCustomSize, type Dims } from "@/lib/box-config/config";
import { sizesThatFit } from "@/lib/box-config/find";
import { boardPrice, withVat } from "@/lib/box-config/price";
import { localized } from "@/lib/localized";
import { dimsText, priceText } from "./format";
import { Step } from "@/components/configurator/step";
import { useConfigurator, useModel } from "./store";

// Step 1 (docs/SUR-MESURE.md §3): the model's standard sizes with activity filters and a search,
// a custom size within the model's limits ("Sur devis"), and "Trouver la boîte pour mon produit".

const keys = ["L", "W", "H"] as const;
const sameSize = (a: Dims, b: Dims) => a.L === b.L && a.W === b.W && a.H === b.H;

export function SizeStep() {
  const t = useTranslations("BoxConfigurator.steps.size");
  const tc = useTranslations("BoxConfigurator");
  const locale = useLocale();
  const id = useId();
  const model = useModel();
  const config = useConfigurator((state) => state.config);
  const settings = useConfigurator((state) => state.settings);
  const update = useConfigurator((state) => state.update);
  const [activity, setActivity] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const custom = isCustomSize(model, config.size);

  const used = new Set(model.sizes.flatMap((size) => size.activities));
  const activities = settings.activities.filter((candidate) => used.has(candidate.id));
  const needle = query.trim().toLowerCase();
  const shown = model.sizes.filter((size) => {
    if (activity && !size.activities.includes(activity)) return false;
    if (!needle) return true;
    const text = [
      `${size.L} ${size.W} ${size.H}`,
      `${size.L}×${size.W}×${size.H}`,
      size.hint ? localized(size.hint, locale) : "",
      ...size.activities.map((a) => {
        const label = settings.activities.find((candidate) => candidate.id === a)?.label;
        return label ? localized(label, locale) : "";
      }),
    ]
      .join(" ")
      .toLowerCase();
    return text.includes(needle);
  });
  const price = (size: Dims) => {
    const board = boardPrice(model, { size }, "brun") ?? boardPrice(model, { size }, "blanc");
    return settings.showPrices && board !== null
      ? t("perPiece", { price: priceText(withVat(board, settings.vatBasisPoints)) })
      : tc("onQuote");
  };

  return (
    <Step n={1} title={t("title")} summary={dimsText(config.size)}>
      <p className="text-sm text-ink-soft">{t("intro")}</p>

      {activities.length > 0 && (
        <div role="group" aria-label={t("filters")} className="mt-4 flex flex-wrap gap-2">
          {[null, ...activities.map((candidate) => candidate.id)].map((value) => (
            <button
              key={value ?? "all"}
              type="button"
              aria-pressed={activity === value}
              onClick={() => setActivity(value)}
              className={cn(
                "h-8 rounded-full border px-3 text-[13px] font-medium transition-colors",
                activity === value
                  ? "border-ink bg-ink text-white"
                  : "border-line-strong bg-white text-ink-soft hover:border-ink",
              )}
            >
              {value === null
                ? t("all")
                : localized(activities.find((candidate) => candidate.id === value)!.label, locale)}
            </button>
          ))}
        </div>
      )}

      <div className="relative mt-3">
        <Search
          className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
          aria-hidden
        />
        <Input
          type="search"
          aria-label={t("search")}
          placeholder={t("searchPlaceholder")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-10 border-line-strong bg-white ps-9"
        />
      </div>

      <fieldset className="mt-4">
        <legend className="sr-only">{t("sizes")}</legend>
        {shown.length === 0 ? (
          <p className="text-sm text-ink-muted">{t("none")}</p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {shown.map((size) => {
              const checked = sameSize(size, config.size);
              const both = model.boardColors.length > 1;
              return (
                <label
                  key={`${size.L}-${size.W}-${size.H}`}
                  className={cn(
                    "relative flex cursor-pointer flex-col gap-0.5 rounded-xl border p-3 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand-purple",
                    checked
                      ? "border-brand-purple bg-purple-tint ring-1 ring-brand-purple"
                      : "border-line hover:border-line-strong",
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-size`}
                    checked={checked}
                    onChange={() => update({ size: { L: size.L, W: size.W, H: size.H } })}
                    className="sr-only"
                  />
                  <span className="font-semibold">{dimsText(size)}</span>
                  <span className="text-ink-soft">{price(size)}</span>
                  {size.hint && (
                    <span className="text-[13px] text-ink-muted">
                      {t("advice", { hint: localized(size.hint, locale) })}
                    </span>
                  )}
                  {both && size.white && (
                    <span className="mt-1 w-fit rounded-full bg-white px-2 py-0.5 text-xs font-medium text-ink-soft ring-1 ring-line">
                      {t("white")}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        )}
      </fieldset>

      <CustomSize key={`${model.id}-${custom}`} open={custom} />
      <FindMyBox />
    </Step>
  );
}

function CustomSize({ open }: { open: boolean }) {
  const t = useTranslations("BoxConfigurator.steps.size.custom");
  const id = useId();
  const model = useModel();
  const size = useConfigurator((state) => state.config.size);
  const update = useConfigurator((state) => state.update);
  // Typed freely, checked when applied: clamping while typing would turn "1" into the minimum.
  const [values, setValues] = useState(() => ({
    L: String(size.L),
    W: String(size.W),
    H: String(size.H),
  }));
  const [wrong, setWrong] = useState<(typeof keys)[number][]>([]);

  function apply(event: FormEvent) {
    event.preventDefault();
    const invalid = keys.filter((key) => {
      const value = Number(values[key]);
      const [min, max] = model.limits[key];
      return values[key].trim() === "" || !Number.isFinite(value) || value < min || value > max;
    });
    setWrong(invalid);
    if (invalid.length === 0) {
      update({
        size: {
          L: clampDim(model, "L", Number(values.L)),
          W: clampDim(model, "W", Number(values.W)),
          H: clampDim(model, "H", Number(values.H)),
        },
      });
    }
  }

  return (
    <details open={open} className="group mt-4 rounded-xl border border-dashed border-line-strong">
      <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-brand-purple">
        {t("open")}
      </summary>
      <form onSubmit={apply} className="space-y-3 px-3 pb-3" noValidate>
        <div className="flex flex-wrap gap-3">
          {keys.map((key) => (
            <div key={key} className="min-w-24 flex-1 space-y-1">
              <label htmlFor={`${id}-${key}`} className="block text-[13px] font-medium">
                {t(key)}
              </label>
              <Input
                id={`${id}-${key}`}
                type="number"
                inputMode="numeric"
                min={model.limits[key][0]}
                max={model.limits[key][1]}
                value={values[key]}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [key]: event.target.value }))
                }
                aria-describedby={`${id}-${key}-range`}
                aria-invalid={wrong.includes(key)}
                className="h-10 border-line-strong bg-white"
                dir="ltr"
              />
              <p id={`${id}-${key}-range`} className="text-xs text-ink-muted">
                {t("range", { min: model.limits[key][0], max: model.limits[key][1] })}
              </p>
            </div>
          ))}
        </div>
        {wrong.length > 0 && (
          <ul role="alert" className="space-y-0.5 text-sm text-red-700">
            {wrong.map((key) => (
              <li key={key}>
                {t("outOfRange", {
                  label: t(key),
                  min: model.limits[key][0],
                  max: model.limits[key][1],
                })}
              </li>
            ))}
          </ul>
        )}
        <Button type="submit" variant="outline" className="h-10 px-4">
          {t("apply")}
        </Button>
        {open && <p className="text-sm text-ink-soft">{t("current")}</p>}
      </form>
    </details>
  );
}

function FindMyBox() {
  const t = useTranslations("BoxConfigurator.steps.size.find");
  const id = useId();
  const model = useModel();
  const size = useConfigurator((state) => state.config.size);
  const update = useConfigurator((state) => state.update);
  const [values, setValues] = useState({ L: "", W: "", H: "", margin: "5" });
  const [result, setResult] = useState<{ product: Dims; margin: number; fits: Dims[] } | null>(
    null,
  );
  const [invalid, setInvalid] = useState(false);

  function search(event: FormEvent) {
    event.preventDefault();
    const product = { L: Number(values.L), W: Number(values.W), H: Number(values.H) };
    const margin = Math.max(0, Number(values.margin) || 0);
    const ok = keys.every((key) => Number.isFinite(product[key]) && product[key] > 0);
    setInvalid(!ok);
    setResult(ok ? { product, margin, fits: sizesThatFit(product, margin, model.sizes) } : null);
  }
  // No standard size: the product plus its margins, as a custom size within the model's limits.
  const customFor = (product: Dims, margin: number) => ({
    L: clampDim(model, "L", product.L + 2 * margin),
    W: clampDim(model, "W", product.W + 2 * margin),
    H: clampDim(model, "H", product.H + 2 * margin),
  });

  return (
    <details className="mt-3 rounded-xl border border-dashed border-line-strong">
      <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-brand-purple">
        {t("open")}
      </summary>
      <form onSubmit={search} className="space-y-3 px-3 pb-3" noValidate>
        <p className="text-[13px] text-ink-soft">{t("intro")}</p>
        <div className="flex flex-wrap gap-3">
          {([...keys, "margin"] as const).map((key) => (
            <div key={key} className="min-w-20 flex-1 space-y-1">
              <label htmlFor={`${id}-${key}`} className="block text-[13px] font-medium">
                {t(key)}
              </label>
              <Input
                id={`${id}-${key}`}
                type="number"
                inputMode="numeric"
                min={key === "margin" ? 0 : 1}
                value={values[key]}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [key]: event.target.value }))
                }
                className="h-10 border-line-strong bg-white"
                dir="ltr"
              />
            </div>
          ))}
        </div>
        {invalid && (
          <p role="alert" className="text-sm text-red-700">
            {t("invalid")}
          </p>
        )}
        <Button type="submit" variant="outline" className="h-10 px-4">
          {t("search")}
        </Button>
        {result && (
          <div role="status" className="space-y-2">
            {result.fits.length > 0 ? (
              <>
                <p className="text-sm font-semibold">{t("results")}</p>
                <ul className="flex flex-wrap gap-2">
                  {result.fits.map((fit) => {
                    const chosen = sameSize(fit, size);
                    return (
                      <li key={`${fit.L}-${fit.W}-${fit.H}`}>
                        <Button
                          type="button"
                          variant={chosen ? "default" : "outline"}
                          className="h-9 px-3 text-sm"
                          aria-pressed={chosen}
                          onClick={() => update({ size: { L: fit.L, W: fit.W, H: fit.H } })}
                        >
                          {chosen
                            ? `${dimsText(fit)} · ${t("chosen")}`
                            : t("choose", { size: dimsText(fit) })}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <>
                <p className="text-sm">{t("noneFits")}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 px-3 text-sm"
                  onClick={() => update({ size: customFor(result.product, result.margin) })}
                >
                  {t("useCustom", { size: dimsText(customFor(result.product, result.margin)) })}
                </Button>
              </>
            )}
          </div>
        )}
      </form>
    </details>
  );
}
