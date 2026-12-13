"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CameraControls, ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, type RootState } from "@react-three/fiber";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import * as THREE from "three";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
// Not lib/box/index: that would bring the PDF code (pdf-lib) into the browser.
import { dieline } from "@/lib/box/dieline";
import { toSVG } from "@/lib/box/svg";
import { foldedBounds } from "@/lib/box/fold3d";
import type { BoxDims, BoxModel, Face } from "@/lib/box/types";
import { BoxMesh, type BoardColors } from "./box-mesh";
import type { FaceArtwork } from "./face-texture";

// The box viewer (docs/SUR-MESURE.md §2–3): a 3D tab with the fold slider (à plat → fermée →
// ouverte), camera presets and a PNG snapshot, and a "Plan de découpe" tab with the dieline and
// its SVG download. Rendered on demand (docs/NOTES-3D.md).

type Preset = "threeQuarter" | "top" | "front" | "back" | "left" | "right" | "inside";

// Camera directions; the distance follows the box's size.
const directions: Record<Preset, [number, number, number]> = {
  threeQuarter: [1, 0.85, 1.35],
  top: [0, 1, 0.02],
  front: [0, 0.2, 1],
  back: [0, 0.2, -1],
  left: [-1, 0.2, 0],
  right: [1, 0.2, 0],
  inside: [0, 1.8, 1.2],
};

const fov = 35;

/**
 * Where to aim and how far to stand to see the whole box at this fold (metres): the distance at
 * which its bounding sphere fills the view, with a margin. BoxMesh stands it centred on the floor.
 */
function framing(model: BoxModel, dims: BoxDims, fold: number) {
  const size = foldedBounds(model, dims, fold).getSize(new THREE.Vector3()).multiplyScalar(0.001);
  const radius = size.length() / 2;
  return { distance: (radius / Math.sin(((fov / 2) * Math.PI) / 180)) * 1.1, height: size.y / 2 };
}

function moveCamera(
  controls: CameraControls | null,
  frame: { distance: number; height: number },
  preset: Preset,
  animate: boolean,
) {
  const [x, y, z] = new THREE.Vector3(...directions[preset])
    .normalize()
    .multiplyScalar(frame.distance)
    .toArray();
  void controls?.setLookAt(x, y + frame.height, z, 0, frame.height, 0, animate);
}

// The view that shows a face, when one is being placed (the bottom keeps the current view).
const faceViewPreset: Partial<Record<Face, Preset>> = {
  top: "top",
  front: "front",
  back: "back",
  left: "left",
  right: "right",
  "inside-top": "inside",
};

export function BoxViewer({
  model,
  dims,
  colors,
  title,
  artworks,
  highlighted,
  focus,
  compact = false,
}: {
  model: BoxModel;
  dims: BoxDims;
  colors: BoardColors;
  /** For the dieline's title block: "Boîte d'expédition à rabat (FEFCO 0427)". */
  title: string;
  /** The customer's pictures, per face (P2.4). */
  artworks?: Partial<Record<Face, FaceArtwork>>;
  /** The chosen print zones, tinted on the box. */
  highlighted?: Face[];
  /** The face being placed: the camera turns to it. */
  focus?: Face | null;
  /**
   * Phones (configurator): a shorter canvas and one row of presets, so the viewer can stay in
   * sight above the steps. Unchanged from lg up.
   */
  compact?: boolean;
}) {
  const t = useTranslations("BoxViewer");
  const opens = model.panels.some((panel) => panel.foldOpen !== undefined);
  const [tab, setTab] = useState<"3d" | "dieline">("3d");
  const [fold, setFold] = useState(1);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const controls = useRef<CameraControls>(null);
  const state = useRef<RootState | null>(null);

  // Camera distance and target from the closed box (metres).
  const frame = useMemo(() => framing(model, dims, 1), [model, dims]);

  function look(preset: Preset) {
    // "Intérieur" opens the box (when it has a lid) to look inside.
    if (preset === "inside" && opens) setFold(2);
    moveCamera(controls.current, frame, preset, true);
  }
  // New box or new size: frame it.
  useEffect(() => {
    moveCamera(controls.current, frame, "threeQuarter", false);
  }, [frame]);
  // A face chosen for placing: show it, the lid opened for its inside, closed for the top.
  const [shownFocus, setShownFocus] = useState(focus);
  if (focus !== shownFocus) {
    setShownFocus(focus);
    if (focus === "inside-top") setFold(2);
    else if (focus === "top" && fold > 1) setFold(1);
  }
  useEffect(() => {
    const preset = focus ? faceViewPreset[focus] : undefined;
    if (preset) moveCamera(controls.current, frame, preset, true);
  }, [focus, frame]);
  // Once the fold slider settles, fit the view to the box as it is now (a flat blank is much
  // wider than the closed box), keeping the viewing angle.
  // (camera-controls' fitToBox would also snap the angle to the nearest side: not wanted.)
  useEffect(() => {
    const timer = setTimeout(() => {
      const current = framing(model, dims, fold);
      void controls.current?.setTarget(0, current.height, 0, true);
      void controls.current?.dollyTo(current.distance, true);
    }, 300);
    return () => clearTimeout(timer);
  }, [model, dims, fold]);

  const svg = useMemo(
    () => toSVG(dieline(model, dims), { title, dims, date: new Date() }),
    [model, dims, title],
  );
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
        <button
          type="button"
          role="tab"
          aria-selected={tab === "3d"}
          className={tabClass(tab === "3d")}
          onClick={() => setTab("3d")}
        >
          {t("tabs.view3d")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "dieline"}
          className={tabClass(tab === "dieline")}
          onClick={() => setTab("dieline")}
        >
          {t("tabs.dieline")}
        </button>
      </div>

      {/* Hidden, not unmounted: the 3D keeps its camera when coming back. */}
      <div hidden={tab !== "3d"} className={cn(compact ? "space-y-2 lg:space-y-3" : "space-y-3")}>
        <div
          className={cn(
            "overflow-hidden rounded-2xl border bg-white",
            compact ? "h-[26vh] min-h-40 lg:aspect-4/3 lg:h-auto" : "aspect-4/3",
          )}
        >
          <Canvas
            data-testid="box-canvas"
            frameloop="demand"
            dpr={[1, 2]}
            shadows
            gl={{ preserveDrawingBuffer: true, antialias: true }}
            camera={{ position: [0.5, 0.4, 0.6], fov, near: 0.01, far: 20 }}
            onCreated={(created) => {
              state.current = created;
            }}
          >
            <color attach="background" args={["#faf7f4"]} />
            <ambientLight intensity={0.45} />
            <directionalLight
              position={[1, 2, 1.4]}
              intensity={1.1}
              castShadow
              shadow-mapSize={[1024, 1024]}
              shadow-camera-left={-1}
              shadow-camera-right={1}
              shadow-camera-top={1}
              shadow-camera-bottom={-1}
              shadow-bias={-0.0005}
              shadow-normalBias={0.002}
            />
            <Environment resolution={128}>
              <Lightformer intensity={2} position={[0, 3, 3]} scale={[6, 2, 1]} />
              <Lightformer intensity={1} position={[-3, 2, -2]} scale={[3, 3, 1]} />
            </Environment>
            <BoxMesh
              model={model}
              dims={dims}
              fold={fold}
              colors={colors}
              artworks={artworks}
              highlighted={highlighted}
            />
            <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={3} blur={2.5} far={1.5} />
            <CameraControls
              ref={controls}
              minDistance={frame.distance * 0.3}
              maxDistance={frame.distance * 3}
              onStart={() => setSnapshot(null)}
            />
          </Canvas>
        </div>

        <label className={cn("block", compact ? "space-y-0.5 lg:space-y-1.5" : "space-y-1.5")}>
          <span className={cn("text-sm font-semibold", compact && "sr-only lg:not-sr-only")}>
            {t("fold")}
          </span>
          <input
            type="range"
            min={0}
            max={opens ? 2 : 1}
            step={0.01}
            value={fold}
            onChange={(event) => setFold(Number(event.target.value))}
            aria-valuetext={fold < 0.5 ? t("flat") : fold <= 1 ? t("closed") : t("open")}
            className="w-full accent-brand-purple"
          />
          <span
            className={cn(
              "justify-between text-xs text-ink-muted",
              compact ? "hidden lg:flex" : "flex",
            )}
          >
            <span>{t("flat")}</span>
            <span>{t("closed")}</span>
            {opens && <span>{t("open")}</span>}
          </span>
        </label>

        <fieldset className="min-w-0">
          <legend className={cn("mb-2 text-sm font-semibold", compact && "sr-only lg:not-sr-only")}>
            {t("presets.label")}
          </legend>
          {/* Compact: one row that scrolls sideways on phones. */}
          <div
            className={cn(
              "flex gap-2",
              compact
                ? "-mx-1 overflow-x-auto px-1 pb-1 lg:flex-wrap lg:overflow-visible"
                : "flex-wrap",
            )}
          >
            {(Object.keys(directions) as Preset[])
              // "Intérieur" opens the box: only for models with a lid.
              .filter((preset) => preset !== "inside" || opens)
              .map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  variant="outline"
                  className={cn("shrink-0 px-3 text-sm", compact ? "h-8 lg:h-9" : "h-9")}
                  onClick={() => look(preset)}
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
              download={`inkolors-${model.id}.png`}
              className="text-sm font-semibold text-brand-purple underline"
            >
              {t("snapshotDownload")}
            </a>
          </div>
        )}
      </div>

      <div hidden={tab !== "dieline"} className="space-y-3">
        <div className="h-[min(70vh,640px)] overflow-auto rounded-2xl border bg-white" dir="ltr">
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated SVG (blob: URL) */}
          <img
            src={svgUrl}
            alt={t("dielineAlt")}
            style={{ width: `${zoom * 100}%`, maxWidth: "none" }}
            className="block"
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
            <a href={svgUrl} download={`plan-de-decoupe-${model.id}.svg`}>
              {t("dielineDownload")}
            </a>
          </Button>
          <p className="w-full text-xs text-ink-muted">{t("dielineNote")}</p>
        </div>
      </div>
    </section>
  );
}
