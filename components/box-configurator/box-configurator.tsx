"use client";

import { useMemo, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { shownArtworks } from "@/components/box/box-artwork";
import { boards } from "@/components/box/box-mesh";
import { BoxViewerLoader } from "@/components/box/box-viewer-loader";
import { StepsContext } from "@/components/configurator/step";
import { StickyViewer } from "@/components/configurator/sticky-viewer";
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
import { ConfiguratorProvider, stepCount, useConfigurator, useModel } from "./store";

// The box configurator (docs/SUR-MESURE.md §2–3, mockup docs/design/configurateur-boites.png):
// the models on top; the 3D viewer on the left (sticky); the seven steps on the right with the
// live price. Phones: the viewer stays under the header, the steps are an accordion and the
// price sits in a bar at the bottom.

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
          <BoxSteps>
            <SizeStep />
            <QuantityStep />
            <BoardStep />
            <ZonesStep />
            <PrintStep />
            <ArtworkStep />
            <ContactStep whatsapp={whatsapp} />
          </BoxSteps>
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
  const setSnapshotter = useConfigurator((state) => state.setSnapshotter);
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

  return (
    <StickyViewer>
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
          onSnapshotter={setSnapshotter}
        />
      )}
      <p className="mt-2 hidden text-sm text-ink-soft lg:block">
        {name} · {dimsText(config.size)} · {tb(`colors.${config.board}`)}
      </p>
    </StickyViewer>
  );
}

/** The step shell (components/configurator/step.tsx) reads the current step from the store. */
function BoxSteps({ children }: { children: ReactNode }) {
  const step = useConfigurator((state) => state.step);
  const setStep = useConfigurator((state) => state.setStep);
  const value = useMemo(() => ({ step, setStep, total: stepCount }), [step, setStep]);
  return <StepsContext.Provider value={value}>{children}</StepsContext.Provider>;
}
