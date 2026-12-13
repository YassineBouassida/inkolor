"use client";

import { useEffect, useMemo, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { shownArtworks } from "@/components/box/box-artwork";
import { boards } from "@/components/box/box-mesh";
import { BoxViewerLoader } from "@/components/box/box-viewer-loader";
import {
  thickness,
  type BoxCatalogModel,
  type BoxConfig,
  type ConfiguratorSettings,
} from "@/lib/box-config/config";
import { boxModels } from "@/lib/box/models";
import { localized } from "@/lib/localized";
import { dimsText } from "./format";
import { PriceBar, StatusCard } from "./price";
import { SizeStep } from "./size-step";
import { ArtworkStep, BoardStep, ContactStep, PrintStep, QuantityStep, ZonesStep } from "./steps";
import { ConfiguratorProvider, useConfigurator, useModel } from "./store";

// The box configurator (docs/SUR-MESURE.md §2–3, mockup docs/design/configurateur-boites.png):
// the models on top; the 3D viewer on the left (sticky); the seven steps on the right with the
// live price. Phones: the viewer stays under the header, the steps are an accordion and the
// price sits in a bar at the bottom.

/** The site header's height on phones (components/site/site-header.tsx). */
const headerHeight = 76;

export function BoxConfigurator({
  models,
  settings,
  initial,
  whatsapp,
}: {
  models: BoxCatalogModel[];
  settings: ConfiguratorSettings;
  initial: BoxConfig;
  whatsapp: string;
}) {
  const t = useTranslations("BoxConfigurator");
  return (
    <ConfiguratorProvider models={models} settings={settings} initial={initial}>
      <ModelChoice />
      {/* minmax(0, …): a column never grows to fit a one-line row inside it (the presets). */}
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:items-start">
        <Viewer />
        <div className="min-w-0 space-y-4" role="group" aria-label={t("stepsLabel")}>
          <div className="hidden lg:block">
            <StatusCard />
          </div>
          <SizeStep />
          <QuantityStep />
          <BoardStep />
          <ZonesStep />
          <PrintStep />
          <ArtworkStep />
          <ContactStep whatsapp={whatsapp} />
          <PriceBar />
        </div>
      </div>
    </ConfiguratorProvider>
  );
}

function ModelChoice() {
  const t = useTranslations("BoxConfigurator.models");
  const locale = useLocale();
  const models = useConfigurator((state) => state.models);
  const current = useConfigurator((state) => state.config.model);
  const chooseModel = useConfigurator((state) => state.chooseModel);

  return (
    <div role="group" aria-label={t("label")} className="flex gap-3 overflow-x-auto pb-1">
      {models.map((model) => (
        <button
          key={model.id}
          type="button"
          aria-pressed={model.id === current}
          onClick={() => chooseModel(model.id)}
          className={cn(
            "flex shrink-0 flex-col rounded-xl border-2 bg-white px-4 py-2.5 text-start transition-colors",
            model.id === current ? "border-brand-purple" : "border-line hover:border-line-strong",
          )}
        >
          <span className="text-[15px] font-semibold">{localized(model.name, locale)}</span>
          <span className="text-xs text-ink-muted">
            {model.standard} · {t("sizes", { count: model.sizes.length })}
          </span>
        </button>
      ))}
    </div>
  );
}

function Viewer() {
  const tb = useTranslations("BoxConfigurator.steps.board");
  const locale = useLocale();
  const model = useModel();
  const config = useConfigurator((state) => state.config);
  const items = useConfigurator((state) => state.items);
  const active = useConfigurator((state) => state.active);
  const geometry = boxModels[config.model];
  const dims = useMemo(
    () => ({ ...config.size, t: thickness(model, config.grade) }),
    [config.size, model, config.grade],
  );
  const artworks = useMemo(
    () => shownArtworks({ zones: config.zones, items }),
    [config.zones, items],
  );
  const name = localized(model.name, locale);
  const sticky = useRef<HTMLDivElement>(null);

  // What covers the page (header, and the viewer on phones; the price and action bars below)
  // becomes its scroll padding: a field focused or scrolled to is never hidden under them.
  useEffect(() => {
    const element = sticky.current;
    if (!element) return;
    const root = document.documentElement;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const measure = () => {
      root.style.scrollPaddingTop = desktop.matches
        ? "120px"
        : `${headerHeight + element.offsetHeight + 8}px`;
      root.style.scrollPaddingBottom = desktop.matches ? "" : "136px";
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    desktop.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", measure);
      root.style.scrollPaddingTop = "";
      root.style.scrollPaddingBottom = "";
    };
  }, []);

  return (
    // Phones: under the sticky site header (76 px); large screens: beside the steps.
    <div
      ref={sticky}
      data-sticky-viewer
      className="sticky top-[76px] z-20 -mx-4 bg-paper px-4 pt-2 pb-1 lg:top-28 lg:mx-0 lg:bg-transparent lg:p-0"
    >
      {geometry && (
        <BoxViewerLoader
          key={config.model}
          model={geometry}
          dims={dims}
          colors={boards[config.board]}
          title={`${name} (${model.standard})`}
          artworks={artworks}
          highlighted={config.zones}
          focus={active}
          compact
        />
      )}
      <p className="mt-2 hidden text-sm text-ink-soft lg:block">
        {name} · {dimsText(config.size)} · {tb(`colors.${config.board}`)}
      </p>
    </div>
  );
}
