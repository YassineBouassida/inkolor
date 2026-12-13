"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { isCustomSize } from "@/lib/box-config/config";
import { boxPrice, type BoxPrice } from "@/lib/box-config/price";
import { localized } from "@/lib/localized";
import { dimsText, priceText } from "./format";
import { scrollToStep } from "@/components/configurator/step";
import { stepCount, useConfigurator, useModel } from "./store";

// The live price (docs/SUR-MESURE.md §2–3): unit price TTC and total at the top of the steps,
// the detailed summary in the last step, and a bar at the bottom on phones. "Sur devis" as soon
// as anything has no price (lib/box-config/price.ts).

const stepKeys = ["size", "quantity", "board", "zones", "print", "artwork", "contact"] as const;

function usePrice(): BoxPrice {
  const model = useModel();
  const config = useConfigurator((state) => state.config);
  const settings = useConfigurator((state) => state.settings);
  return boxPrice(model, config, settings);
}

export function StatusCard() {
  const t = useTranslations("BoxConfigurator");
  const tb = useTranslations("BoxConfigurator.steps.board");
  const model = useModel();
  const config = useConfigurator((state) => state.config);
  const step = useConfigurator((state) => state.step);
  const price = usePrice();
  const chips = [
    dimsText(config.size),
    ...(isCustomSize(model, config.size) ? [t("chips.custom")] : []),
    tb(`colors.${config.board}`),
    t("chips.faces", { count: config.zones.length }),
    t("chips.pieces", { count: config.qty }),
  ];

  return (
    <div className="rounded-2xl border bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] text-ink-muted">
            {t("progress", { n: step, total: stepCount })}
          </p>
          <p className="text-lg font-semibold">{t(`steps.${stepKeys[step - 1]}.title`)}</p>
        </div>
        <div className="text-end" aria-live="polite">
          <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            {t("unitPrice")}
          </p>
          <p className="text-xl font-bold text-brand-purple" data-testid="unit-price">
            {price.kind === "price" ? priceText(price.unitTtc) : t("onQuote")}
          </p>
          {price.kind === "price" && (
            <p className="text-xs text-ink-muted">
              {t("unitPriceNote")} · {t("total")} {priceText(price.totalTtc)}
            </p>
          )}
        </div>
      </div>
      <ol className="mt-3 flex gap-1.5" aria-hidden>
        {stepKeys.map((key, index) => (
          <li
            key={key}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              index < step ? "bg-brand-purple" : "bg-line",
            )}
          />
        ))}
      </ol>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <li
            key={chip}
            className="rounded-full bg-purple-tint px-2.5 py-1 text-xs font-medium text-brand-purple"
          >
            {chip}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Summary() {
  const t = useTranslations("BoxConfigurator.summary");
  const tb = useTranslations("BoxConfigurator.steps.board");
  const tc = useTranslations("BoxConfigurator");
  const locale = useLocale();
  const config = useConfigurator((state) => state.config);
  const settings = useConfigurator((state) => state.settings);
  const price = usePrice();
  const print = settings.printTypes.find((type) => type.id === config.print);
  const printName = print
    ? localized(print.label, locale)
    : config.zones.length > 0
      ? t("printPending")
      : t("noPrint");
  const rate = settings.vatBasisPoints / 100;

  const rows: [string, string][] = [
    [t("box", { size: dimsText(config.size), board: tb(`colors.${config.board}`) }), ""],
  ];
  if (price.kind === "price") {
    rows[0][1] = priceText(price.board);
    rows.push([t("printLine", { print: printName }), price.print ? priceText(price.print) : "—"]);
    rows.push([t("quantity"), `× ${config.qty}`]);
    if (config.zones.length > 0 && config.print) {
      rows.push(price.plates > 0 ? [t("plates"), priceText(price.plates)] : [t("platesFree"), "—"]);
    }
  } else {
    rows.push([printName, ""], [t("quantity"), `× ${config.qty}`]);
  }

  return (
    <section aria-label={t("title")} className="rounded-xl bg-paper p-4 text-sm">
      <dl className="space-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="shrink-0 font-medium">{value}</dd>
          </div>
        ))}
        {price.kind === "price" ? (
          <>
            <div className="flex justify-between gap-4 border-t pt-1.5">
              <dt className="text-ink-soft">{t("totalHt")}</dt>
              <dd className="font-medium">{priceText(price.totalHt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">{t("vat", { rate })}</dt>
              <dd className="font-medium">{priceText(price.vat)}</dd>
            </div>
            <div className="flex justify-between gap-4 text-base">
              <dt className="font-semibold">{t("totalTtc")}</dt>
              <dd className="font-bold text-brand-purple" data-testid="total-ttc">
                {priceText(price.totalTtc)}
              </dd>
            </div>
          </>
        ) : (
          <div className="flex justify-between gap-4 border-t pt-1.5 text-base">
            <dt className="font-semibold">{t("totalTtc")}</dt>
            <dd className="font-bold text-brand-purple" data-testid="total-ttc">
              {tc("onQuote")}
            </dd>
          </div>
        )}
      </dl>
      {price.kind === "quote" && (
        <ul className="mt-2 space-y-0.5 text-[13px] text-ink-muted">
          {price.reasons.map((reason) => (
            <li key={reason}>{t(`reasons.${reason}`)}</li>
          ))}
        </ul>
      )}
      {config.design && <p className="mt-2 text-[13px] text-ink-muted">{t("design")}</p>}
    </section>
  );
}

/** Phones: the price stays in sight above the site's bottom bar. */
export function PriceBar() {
  const t = useTranslations("BoxConfigurator");
  const setStep = useConfigurator((state) => state.setStep);
  const price = usePrice();

  return (
    <div
      role="region"
      aria-label={t("priceBar")}
      className="sticky bottom-14 z-30 -mx-4 flex items-center justify-between gap-3 border-t bg-white px-4 py-3 shadow-[0_-2px_8px_rgb(0_0_0/.06)] lg:hidden"
    >
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{t("unitPrice")}</p>
        <p className="font-bold text-brand-purple">
          {price.kind === "price" ? priceText(price.unitTtc) : t("onQuote")}
          {price.kind === "price" && (
            <span className="ms-2 text-xs font-normal text-ink-muted">
              {t("total")} {priceText(price.totalTtc)}
            </span>
          )}
        </p>
      </div>
      <Button
        type="button"
        className="h-11 shrink-0 px-4 font-semibold"
        onClick={() => {
          setStep(stepCount);
          scrollToStep(stepCount);
        }}
      >
        {t("toQuote")}
      </Button>
    </div>
  );
}
