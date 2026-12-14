import { ExternalLink } from "lucide-react";
import {
  BoxOptionsForm,
  InfoTextsForm,
  ModelToggle,
  PrintForm,
  RangesForm,
  SizeForm,
} from "@/components/admin/configurator-forms";
import { Card, PageHeader } from "@/components/admin/ui";
import { Link } from "@/i18n/navigation";
import { getConfiguratorAdmin } from "@/lib/admin/configurator";
import type { Limits, Quantities, RangeRow } from "@/lib/admin/configurator-rules";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";

// Configurateur (docs/PLAN.md P2.8, docs/SUR-MESURE.md §3 Price), admin only: the box models on
// or off with their limits, quantities, standard sizes and prices; the print prices; the floor
// display's ranges; the info texts under the configurators' summary.

export default async function ConfiguratorAdminPage() {
  await requireBackOffice("/admin/configurateur", { adminOnly: true });
  const data = await getConfiguratorAdmin();
  const prices = data.printPrices;

  return (
    <>
      <PageHeader title={bt("configurator.title")}>
        <Link
          href="/sur-mesure/boites"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ExternalLink className="size-4" aria-hidden />
          {bt("configurator.openBoxes")}
        </Link>
        <Link
          href="/sur-mesure/presentoir"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
        >
          <ExternalLink className="size-4" aria-hidden />
          {bt("configurator.openDisplay")}
        </Link>
      </PageHeader>
      <p className="mb-6 max-w-3xl text-sm text-ink-soft">{bt("configurator.intro")}</p>

      <div className="max-w-5xl space-y-4">
        <h2 className="text-xl font-bold">{bt("configurator.boxes")}</h2>
        {data.boxes.map((model) => {
          const options = model.options as {
            standard?: string;
            boardColors?: string[];
            limits?: Limits;
            qty?: Quantities;
          };
          const name = model.name.fr;
          return (
            <Card key={model.id}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{name}</h3>
                  <p className="text-xs text-ink-muted">
                    {options.standard} · {bt("configurator.version", { version: model.version })}
                  </p>
                </div>
                <ModelToggle id={model.id} name={name} enabled={model.enabled} />
              </div>
              {!model.enabled && (
                <p className="mb-4 rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft ring-1 ring-line">
                  {bt("configurator.off")}
                </p>
              )}
              <BoxOptionsForm
                id={model.id}
                limits={options.limits ?? { L: [50, 800], W: [50, 600], H: [20, 800] }}
                qty={options.qty ?? { step: 1, default: 100, recommended: 100 }}
              />
              <h4 className="mt-6 text-base font-semibold">{bt("configurator.sizes.title")}</h4>
              <p className="mb-3 text-xs text-ink-muted">{bt("configurator.sizes.hint")}</p>
              <div className="space-y-2">
                {model.sizes.length === 0 && (
                  <p className="text-sm text-ink-muted">{bt("configurator.sizes.none")}</p>
                )}
                {[
                  ...model.sizes.map((size) => ({
                    key: String(size.id),
                    row: {
                      id: size.id,
                      L: size.lengthMm,
                      W: size.widthMm,
                      H: size.heightMm,
                      hint: size.hint,
                      activities: size.activities,
                      white: size.whiteAvailable,
                      priceBrown: size.priceBrownMillimes,
                      priceWhite: size.priceWhiteMillimes,
                      archived: size.archived,
                    },
                  })),
                  // Keyed by the count: once a size is added, the form starts empty again.
                  {
                    key: `new-${model.sizes.length}`,
                    row: {
                      id: null,
                      L: "" as const,
                      W: "" as const,
                      H: "" as const,
                      hint: null,
                      activities: [],
                      white: false,
                      priceBrown: null,
                      priceWhite: null,
                      archived: false,
                    },
                  },
                ].map(({ key, row }) => (
                  <SizeForm
                    key={key}
                    modelId={model.id}
                    size={row}
                    activities={data.activities}
                    whiteBoard={(options.boardColors ?? []).includes("blanc")}
                  />
                ))}
              </div>
            </Card>
          );
        })}

        <Card title={bt("configurator.print.title")}>
          <PrintForm
            values={{
              showPrices: data.showPrices,
              perColourFace: prices.perColourFaceMillimes ?? null,
              smallRunPerColourFace: prices.smallRunPerColourFaceMillimes ?? null,
              platePerColourFace: prices.platePerColourFaceMillimes ?? null,
              smallRunThreshold: data.smallRunThreshold,
              plateFreeFromQty: data.plateFreeFromQty,
            }}
          />
        </Card>

        {data.display && (
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{bt("configurator.display.title")}</h2>
                <p className="text-xs text-ink-muted">
                  {data.display.name.fr} ·{" "}
                  {bt("configurator.version", { version: data.display.version })}
                </p>
              </div>
              <ModelToggle
                id={data.display.id}
                name={data.display.name.fr}
                enabled={data.display.enabled}
              />
            </div>
            <RangesForm
              id={data.display.id}
              ranges={
                (data.display.options as { ranges: Record<string, RangeRow> }).ranges as Parameters<
                  typeof RangesForm
                >[0]["ranges"]
              }
            />
          </Card>
        )}

        <Card title={bt("configurator.texts.title")}>
          <InfoTextsForm texts={data.infoTexts} />
        </Card>
      </div>
    </>
  );
}
