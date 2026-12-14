"use client";

import { useMemo, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { shownArtworks } from "@/components/box/box-artwork";
import { scrollToStep, StepsContext } from "@/components/configurator/step";
import { StickyViewer } from "@/components/configurator/sticky-viewer";
import { DisplayViewerLoader } from "@/components/display/display-viewer-loader";
import { Button } from "@/components/ui/button";
import { displayFaces, type DisplayCatalog, type DisplayConfig } from "@/lib/display/config";
import { localized } from "@/lib/localized";
import {
  ArtworkStep,
  BaseStep,
  ColorStep,
  ContactStep,
  LoadStep,
  QuantityStep,
  ShelvesStep,
  SizeStep,
  sizeText,
} from "./steps";
import { DisplayProvider, stepCount, useDisplay } from "./store";

// The floor display configurator (docs/SUR-MESURE.md §2 and §4): the 3D viewer on the left
// (sticky), the eight steps on the right. Priced on quote only (no grid in v1). Phones: the
// viewer stays under the header, the steps are an accordion, a bar at the bottom.

const stepKeys = [
  "size",
  "shelves",
  "base",
  "load",
  "color",
  "artwork",
  "quantity",
  "contact",
] as const;

export function DisplayConfigurator({
  catalog,
  initial,
  whatsapp,
}: {
  catalog: DisplayCatalog;
  initial: DisplayConfig;
  whatsapp: string;
}) {
  const t = useTranslations("DisplayConfigurator");
  return (
    <DisplayProvider catalog={catalog} initial={initial}>
      {/* minmax(0, …): a column never grows to fit a one-line row inside it (the presets). */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:items-start">
        <Viewer />
        <div className="min-w-0 space-y-4" role="group" aria-label={t("stepsLabel")}>
          <div className="hidden lg:block">
            <StatusCard />
          </div>
          <Steps>
            <SizeStep />
            <ShelvesStep />
            <BaseStep />
            <LoadStep />
            <ColorStep />
            <ArtworkStep />
            <QuantityStep />
            <ContactStep whatsapp={whatsapp} />
          </Steps>
          <PriceBar />
        </div>
      </div>
    </DisplayProvider>
  );
}

function Steps({ children }: { children: ReactNode }) {
  const step = useDisplay((state) => state.step);
  const setStep = useDisplay((state) => state.setStep);
  const value = useMemo(() => ({ step, setStep, total: stepCount }), [step, setStep]);
  return <StepsContext.Provider value={value}>{children}</StepsContext.Provider>;
}

function Viewer() {
  const t = useTranslations("DisplayConfigurator");
  const locale = useLocale();
  const catalog = useDisplay((state) => state.catalog);
  const config = useDisplay((state) => state.config);
  const items = useDisplay((state) => state.items);
  const active = useDisplay((state) => state.active);
  const setSnapshotter = useDisplay((state) => state.setSnapshotter);
  const artworks = useMemo(() => shownArtworks({ zones: displayFaces, items }), [items]);
  const name = localized(catalog.name, locale);

  return (
    <StickyViewer>
      <DisplayViewerLoader
        config={config}
        title={name}
        artworks={artworks}
        focus={active}
        compact
        onSnapshotter={setSnapshotter}
      />
      <p className="mt-2 hidden text-sm text-ink-soft lg:block">
        {name} · {sizeText(config)} · {t("chips.shelves", { count: config.shelves.count })}
      </p>
    </StickyViewer>
  );
}

function StatusCard() {
  const t = useTranslations("DisplayConfigurator");
  const tc = useTranslations("DisplayConfigurator.steps.color");
  const config = useDisplay((state) => state.config);
  const step = useDisplay((state) => state.step);
  const chips = [
    sizeText(config),
    t("chips.shelves", { count: config.shelves.count }),
    tc(`options.${config.color}`),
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
        <div className="text-end">
          <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            {t("price")}
          </p>
          <p className="text-xl font-bold text-brand-purple">{t("onQuote")}</p>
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

/** Phones: the way to the request stays in sight above the site's bottom bar. */
function PriceBar() {
  const t = useTranslations("DisplayConfigurator");
  const setStep = useDisplay((state) => state.setStep);
  return (
    <div
      role="region"
      aria-label={t("priceBar")}
      className="sticky bottom-14 z-30 -mx-4 flex items-center justify-between gap-3 border-t bg-white px-4 py-3 shadow-[0_-2px_8px_rgb(0_0_0/.06)] lg:hidden"
    >
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{t("price")}</p>
        <p className="font-bold text-brand-purple">{t("onQuote")}</p>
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
