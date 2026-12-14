"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CameraControls } from "@react-three/drei";
import type { RootState } from "@react-three/fiber";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import * as THREE from "three";
import { cn } from "cn";
import type { FaceArtwork } from "@/components/box/face-texture";
import { framing, moveCamera, Stage, withControls, type Frame } from "@/components/three/stage";
import type { Snapshotter } from "@/components/configurator/request-form";
import { Button } from "@/components/ui/button";
import type { DisplayConfig, DisplayFace } from "@/lib/display/config";
import { displaySVG } from "@/lib/display/drawing";
import { displayBounds, displayParts } from "@/lib/display/geometry";
import { DisplayMesh } from "./display-mesh";

// The floor display viewer (docs/SUR-MESURE.md §2 and §4): a 3D tab with the assembly slider
// (à plat ↔ monté), camera presets and a PNG snapshot, and a "Plan coté" tab with the
// dimensioned front and side views and their SVG download. Same studio as the box (Stage).

type Preset = "threeQuarter" | "front" | "left" | "right" | "back" | "top";

const directions: Record<Preset, [number, number, number]> = {
  threeQuarter: [1, 0.55, 1.5],
  front: [0, 0.15, 1],
  left: [-1, 0.15, 0],
  right: [1, 0.15, 0],
  back: [0, 0.15, -1],
  top: [0, 1, 0.35],
};

// The view that shows a face being placed.
const facePreset: Record<DisplayFace, Preset> = {
  fronton: "front",
  "cote-gauche": "left",
  "cote-droit": "right",
  "bandeau-bas": "front",
  rebords: "front",
};

function displayFraming(config: DisplayConfig, assembly: number) {
  const parts = displayParts(config);
  const box = displayBounds(parts, assembly, config.height * 10 * 0.3);
  return framing(box.getSize(new THREE.Vector3()).multiplyScalar(0.001));
}

const lookFrom = (
  controls: CameraControls | null,
  frame: Frame,
  preset: Preset,
  animate: boolean,
) => moveCamera(controls, frame, directions[preset], animate);

export function DisplayViewer({
  config,
  title,
  artworks,
  focus,
  compact = false,
  onSnapshotter,
}: {
  config: DisplayConfig;
  /** For the drawing's title block: "Présentoir de sol en carton". */
  title: string;
  artworks?: Partial<Record<DisplayFace, FaceArtwork>>;
  /** The face being placed: the camera turns to it, and it is outlined. */
  focus?: DisplayFace | null;
  compact?: boolean;
  /** Receives what renders the view as a PNG, once the canvas exists (quote requests). */
  onSnapshotter?: (take: Snapshotter) => void;
}) {
  const t = useTranslations("DisplayViewer");
  const [tab, setTab] = useState<"3d" | "plan">("3d");
  const [assembly, setAssembly] = useState(1);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const controls = useRef<CameraControls>(null);
  const state = useRef<RootState | null>(null);
  const highlighted = useMemo(() => (focus ? [focus] : []), [focus]);
  // The largest size seen: the shadow covers the kit laid flat as well.
  const extent = Math.max(1, (config.height + config.width) / 100);

  // Assembled, the display is exactly its height × width × depth (cm → m): only a new size
  // reframes it, not a new shelf or colour.
  const { height, width, depth } = config;
  const frame = useMemo(
    () => framing(new THREE.Vector3(width, height, depth).multiplyScalar(0.01)),
    [width, height, depth],
  );
  useEffect(
    () => withControls(controls, (current) => lookFrom(current, frame, "threeQuarter", false)),
    [frame],
  );

  // A face chosen for placing: the display assembled, seen from that side.
  const [shownFocus, setShownFocus] = useState(focus);
  if (focus !== shownFocus) {
    setShownFocus(focus);
    if (focus) setAssembly(1);
  }
  useEffect(() => {
    if (focus) lookFrom(controls.current, frame, facePreset[focus], true);
  }, [focus, frame]);
  // Once the slider settles, fit the view to the display as it is (the kit is much wider).
  useEffect(() => {
    const timer = setTimeout(() => {
      const current = displayFraming(config, assembly);
      void controls.current?.setTarget(0, current.height, 0, true);
      void controls.current?.dollyTo(current.distance, true);
    }, 300);
    return () => clearTimeout(timer);
  }, [config, assembly]);

  const svg = useMemo(() => displaySVG(config, { title, date: new Date() }), [config, title]);
  const svgUrl = useMemo(
    () => URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })),
    [svg],
  );
  useEffect(() => () => URL.revokeObjectURL(svgUrl), [svgUrl]);

  function takeSnapshot() {
    const current = state.current;
    if (!current) return;
    current.gl.render(current.scene, current.camera);
    setSnapshot(current.gl.domElement.toDataURL("image/png"));
  }

  const tabClass = (active: boolean) =>
    cn(
      "rounded-md px-4 text-sm font-semibold",
      compact ? "h-8 lg:h-9" : "h-9",
      active ? "bg-white text-brand-purple shadow-sm" : "text-ink-soft hover:text-ink",
    );

  return (
    <section aria-label={t("label")} className="space-y-3">
      <div role="tablist" className="inline-flex rounded-lg bg-paper p-1 ring-1 ring-line">
        {(["3d", "plan"] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tabClass(tab === key)}
            onClick={() => setTab(key)}
          >
            {t(`tabs.${key}`)}
          </button>
        ))}
      </div>

      {/* Hidden, not unmounted: the 3D keeps its camera when coming back. */}
      <div hidden={tab !== "3d"} className={cn(compact ? "space-y-2 lg:space-y-3" : "space-y-3")}>
        <Stage
          controls={controls}
          onCreated={(created) => {
            state.current = created;
            onSnapshotter?.(() => {
              created.gl.render(created.scene, created.camera);
              return created.gl.domElement.toDataURL("image/png");
            });
          }}
          frame={frame}
          compact={compact}
          shadowExtent={extent}
          onStart={() => setSnapshot(null)}
        >
          <DisplayMesh
            config={config}
            assembly={assembly}
            artworks={artworks}
            highlighted={highlighted}
          />
        </Stage>

        <label className={cn("block", compact ? "space-y-0.5 lg:space-y-1.5" : "space-y-1.5")}>
          <span className={cn("text-sm font-semibold", compact && "sr-only lg:not-sr-only")}>
            {t("assembly")}
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={assembly}
            onChange={(event) => setAssembly(Number(event.target.value))}
            aria-valuetext={assembly < 0.5 ? t("flat") : t("assembled")}
            className="w-full accent-brand-purple"
          />
          <span
            className={cn(
              "justify-between text-xs text-ink-muted",
              compact ? "hidden lg:flex" : "flex",
            )}
          >
            <span>{t("flat")}</span>
            <span>{t("assembled")}</span>
          </span>
        </label>

        <fieldset className="min-w-0">
          <legend className={cn("mb-2 text-sm font-semibold", compact && "sr-only lg:not-sr-only")}>
            {t("presets.label")}
          </legend>
          <div
            className={cn(
              "flex gap-2",
              compact
                ? "-mx-1 overflow-x-auto px-1 pb-1 lg:flex-wrap lg:overflow-visible"
                : "flex-wrap",
            )}
          >
            {(Object.keys(directions) as Preset[]).map((preset) => (
              <Button
                key={preset}
                type="button"
                variant="outline"
                className={cn("shrink-0 px-3 text-sm", compact ? "h-8 lg:h-9" : "h-9")}
                onClick={() => {
                  setAssembly(1);
                  lookFrom(controls.current, frame, preset, true);
                }}
              >
                {t(`presets.${preset}`)}
              </Button>
            ))}
          </div>
        </fieldset>

        <div className={cn("flex-wrap items-center gap-3", compact ? "hidden lg:flex" : "flex")}>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={takeSnapshot}>
            {t("snapshot")}
          </Button>
          <p className="text-xs text-ink-muted">
            <span className="hidden pointer-fine:inline">{t("hintMouse")}</span>
            <span className="pointer-fine:hidden">{t("hintTouch")}</span>
          </p>
        </div>
        {snapshot && (
          <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL */}
            <img src={snapshot} alt={t("snapshotAlt")} className="max-w-xs rounded-lg border" />
            <a
              href={snapshot}
              download="inkolors-presentoir.png"
              className="text-sm font-semibold text-brand-purple underline"
            >
              {t("snapshotDownload")}
            </a>
          </div>
        )}
      </div>

      <div hidden={tab !== "plan"} className="space-y-3">
        <div className="h-[min(70vh,640px)] overflow-auto rounded-2xl border bg-white" dir="ltr">
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated SVG (blob: URL) */}
          <img
            src={svgUrl}
            alt={t("planAlt")}
            // A display is tall: fitted to the height, the whole drawing shows at first.
            style={{ height: `${zoom * 100}%`, width: "auto", maxWidth: "none" }}
            className="mx-auto block"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-9"
            aria-label={t("zoomOut")}
            disabled={zoom <= 0.5}
            onClick={() => setZoom((value) => Math.max(0.5, value / 1.5))}
          >
            <Minus className="size-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-9"
            aria-label={t("zoomIn")}
            disabled={zoom >= 4}
            onClick={() => setZoom((value) => Math.min(4, value * 1.5))}
          >
            <Plus className="size-4" aria-hidden />
          </Button>
          <Button asChild className="h-9 px-4">
            <a href={svgUrl} download="plan-presentoir.svg">
              {t("planDownload")}
            </a>
          </Button>
          <p className="w-full text-xs text-ink-muted">{t("planNote")}</p>
        </div>
      </div>
    </section>
  );
}
