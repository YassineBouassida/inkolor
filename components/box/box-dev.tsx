"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { faceViews } from "@/lib/box/fold3d";
import { boxModels } from "@/lib/box/models";
import type { Face } from "@/lib/box/types";
import { BoxArtwork, shownArtworks, type BoxArtworkState } from "./box-artwork";
import { boards } from "./box-mesh";
import { BoxViewerLoader } from "./box-viewer-loader";

// Dev only (/dev/boites): any seeded model at any size, before the configurator (P2.5). The
// labels here aren't translated: the viewer's are.

export type DevModel = {
  id: string;
  name: string;
  standard: string;
  thickness: number;
  sizes: { L: number; W: number; H: number }[];
};

export function BoxDev({ models }: { models: DevModel[] }) {
  const [modelId, setModelId] = useState(models[0]?.id ?? "");
  const current = models.find((model) => model.id === modelId) ?? models[0];
  const [dims, setDims] = useState(() => ({ ...current.sizes[0], t: current.thickness }));
  const [board, setBoard] = useState<keyof typeof boards>("brun");
  // Pictures are kept per face across models; zones only count where the model has the face.
  const [artwork, setArtwork] = useState<BoxArtworkState>({ zones: ["front"], items: {} });
  const [active, setActive] = useState<Face | null>(null);
  const model = boxModels[current.id];
  const faces = useMemo(
    () => new Set(model ? faceViews(model, dims).map((view) => view.face) : []),
    [model, dims],
  );
  const shown = useMemo(
    () => ({ ...artwork, zones: artwork.zones.filter((face) => faces.has(face)) }),
    [artwork, faces],
  );
  const artworks = useMemo(() => shownArtworks(shown), [shown]);

  const number = (key: "L" | "W" | "H" | "t") => (
    <div className="space-y-1">
      <Label htmlFor={`dev-${key}`}>{key} (mm)</Label>
      <Input
        id={`dev-${key}`}
        type="number"
        min={key === "t" ? 0.3 : 20}
        step={key === "t" ? 0.1 : 1}
        value={dims[key]}
        onChange={(event) => {
          const value = Number(event.target.value);
          if (value > 0) setDims((current) => ({ ...current, [key]: value }));
        }}
        className="h-10 w-24"
        dir="ltr"
      />
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {model && (
        <BoxViewerLoader
          key={current.id}
          model={model}
          dims={dims}
          colors={boards[board]}
          title={`${current.name} (${current.standard})`}
          artworks={artworks}
          highlighted={shown.zones}
          focus={active}
        />
      )}
      <div className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="dev-model">Modèle</Label>
          <select
            id="dev-model"
            value={modelId}
            onChange={(event) => {
              const next = models.find((model) => model.id === event.target.value)!;
              setModelId(next.id);
              setDims({ ...next.sizes[0], t: next.thickness });
            }}
            className="h-10 w-full rounded-lg border border-line-strong bg-white px-2.5"
          >
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-3">
          {number("L")}
          {number("W")}
          {number("H")}
          {number("t")}
        </div>
        <div className="space-y-1">
          <Label htmlFor="dev-board">Carton</Label>
          <select
            id="dev-board"
            value={board}
            onChange={(event) => setBoard(event.target.value as keyof typeof boards)}
            className="h-10 w-full rounded-lg border border-line-strong bg-white px-2.5"
          >
            <option value="brun">Brun kraft</option>
            <option value="blanc">Blanc</option>
          </select>
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold">Tailles du seed</p>
          <div className="flex flex-wrap gap-2">
            {current.sizes.map((size) => (
              <button
                key={`${size.L}-${size.W}-${size.H}`}
                type="button"
                onClick={() => setDims({ ...size, t: dims.t })}
                className="rounded-full border px-3 py-1 text-sm hover:bg-purple-tint"
              >
                {size.L} × {size.W} × {size.H}
              </button>
            ))}
          </div>
        </div>
        {model && (
          <BoxArtwork
            model={model}
            dims={dims}
            colors={boards[board]}
            value={shown}
            onChange={(update) => setArtwork((current) => update(current))}
            active={active}
            onActiveChange={setActive}
          />
        )}
      </div>
    </div>
  );
}
