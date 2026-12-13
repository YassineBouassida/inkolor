"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Crosshair, Expand, FileUp, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { thumbnails } from "@/lib/artwork/thumbnails";
import { uploadArtwork } from "@/lib/artwork/upload";
import {
  centred,
  clampScale,
  defaultPlacement,
  filled,
  maxScale,
  minScale,
  moved,
  placedRect,
  type Placement,
  type QuarterTurn,
} from "@/lib/box/artwork";
import { faceViews, type FaceView } from "@/lib/box/fold3d";
import type { BoxDims, BoxModel, Face } from "@/lib/box/types";
import { fileExtension } from "@/lib/storage/files";
import type { BoardColors } from "./box-mesh";
import { forgetImage, type FaceArtwork } from "./face-texture";

// Print zones and the customer's picture on each (docs/SUR-MESURE.md §3, docs/PLAN.md P2.4):
// tick the faces to print, add a file per face (image, or the first page of a PDF through
// pdf.js), and place it on a 2D preview of the face: drag or arrow keys, size, quarter turns.
// The 3D box shows the same placement (BoxViewer `artworks`). Each file goes to private storage
// at once; its upload id is what the quote request (P2.7) attaches.

export type FaceItem = FaceArtwork & {
  name: string;
  status: "uploading" | "done" | "failed";
  progress: number;
  uploadId?: string;
};

export type BoxArtworkState = {
  zones: Face[];
  items: Partial<Record<Face, FaceItem>>;
};

const accept = ["png", "jpg", "jpeg", "webp", "svg", "pdf"];
/** Kept clear of the cut, in millimetres: the same as the bleed (lib/box/dieline.ts). */
const safeMm = 3;
/** Texture-quality render of a PDF's first page. */
const pdfWidth = 2000;
const faceOrder: Face[] = ["front", "back", "left", "right", "top", "bottom", "inside-top"];

/** The pictures the 3D box shows: only on the zones still ticked. */
export function shownArtworks(state: BoxArtworkState) {
  return Object.fromEntries(
    state.zones.flatMap((face) => {
      const item = state.items[face];
      return item ? [[face, item]] : [];
    }),
  ) as Partial<Record<Face, FaceArtwork>>;
}

export function BoxArtwork({
  model,
  dims,
  colors,
  value,
  onChange,
  active,
  onActiveChange,
  mode = "zones",
}: {
  model: BoxModel;
  dims: BoxDims;
  colors: BoardColors;
  value: BoxArtworkState;
  onChange: (update: (state: BoxArtworkState) => BoxArtworkState) => void;
  /** The face being placed. */
  active: Face | null;
  onActiveChange: (face: Face | null) => void;
  /**
   * "zones": tick the faces here too (dev page). "files": the ticked faces only, the zones being
   * chosen in a step of their own (the configurator).
   */
  mode?: "zones" | "files";
}) {
  const t = useTranslations("BoxArtwork");
  const views = useMemo(() => faceViews(model, dims), [model, dims]);
  const [status, setStatus] = useState("");
  const setItem = (face: Face, update: (item: FaceItem) => FaceItem) =>
    onChange((state) => {
      const item = state.items[face];
      return item ? { ...state, items: { ...state.items, [face]: update(item) } } : state;
    });

  function toggle(face: Face, on: boolean) {
    onChange((state) => ({
      ...state,
      zones: on ? [...state.zones, face] : state.zones.filter((zone) => zone !== face),
    }));
    if (!on && active === face) onActiveChange(null);
  }

  function remove(face: Face) {
    const item = value.items[face];
    if (item) {
      URL.revokeObjectURL(item.url);
      forgetImage(item.url);
    }
    onChange((state) => {
      const items = { ...state.items };
      delete items[face];
      return { ...state, items };
    });
    if (active === face) onActiveChange(null);
  }

  async function add(view: FaceView, file: File) {
    const extension = fileExtension(file.name) ?? "";
    if (!accept.includes(extension)) {
      setStatus(t("wrongType", { name: file.name }));
      return;
    }
    // The first page only: a face shows one picture.
    const [page] = await thumbnails(file, extension, 1, pdfWidth);
    if (!page) {
      setStatus(t("unreadable", { name: file.name }));
      return;
    }
    const previous = value.items[view.face];
    if (previous) {
      URL.revokeObjectURL(previous.url);
      forgetImage(previous.url);
    }
    const image = { w: page.width, h: page.height };
    const item: FaceItem = {
      name: file.name,
      url: page.url,
      width: page.width,
      height: page.height,
      placement: defaultPlacement(view, image),
      status: "uploading",
      progress: 0,
    };
    onChange((state) => ({ ...state, items: { ...state.items, [view.face]: item } }));
    onActiveChange(view.face);
    setStatus(t("uploading", { name: file.name }));
    // Only the latest file of the face takes the upload's result.
    const mine = (current: FaceItem) => current.url === page.url;
    try {
      const { id } = await uploadArtwork(
        file,
        (progress) =>
          setItem(view.face, (current) => (mine(current) ? { ...current, progress } : current)),
        view.face,
      );
      setItem(view.face, (current) =>
        mine(current) ? { ...current, status: "done", progress: 100, uploadId: id } : current,
      );
      setStatus(t("uploaded", { name: file.name }));
    } catch {
      setItem(view.face, (current) => (mine(current) ? { ...current, status: "failed" } : current));
      setStatus(t("failed", { name: file.name }));
    }
  }

  const groups = (["outside", "inside"] as const)
    .map((side) => ({
      side,
      views: views
        .filter(
          (view) => view.side === side && (mode === "zones" || value.zones.includes(view.face)),
        )
        .sort((a, b) => faceOrder.indexOf(a.face) - faceOrder.indexOf(b.face)),
    }))
    .filter((group) => group.views.length > 0);
  const editing = views.find((view) => view.face === active && value.zones.includes(view.face));
  const editingItem = editing ? value.items[editing.face] : undefined;

  return (
    <section
      aria-labelledby={mode === "zones" ? "box-artwork-title" : undefined}
      aria-label={mode === "files" ? t("files") : undefined}
      className="space-y-4"
    >
      {mode === "zones" && (
        <div>
          <h2 id="box-artwork-title" className="text-base font-semibold">
            {t("zones")}
          </h2>
          <p className="mt-1 text-[13px] text-ink-muted">{t("zonesHint")}</p>
        </div>
      )}

      {groups.map((group) => (
        <fieldset key={group.side} className="space-y-2">
          <legend className="mb-1 text-sm font-semibold text-ink-soft">{t(group.side)}</legend>
          {group.views.map((view) => (
            <FaceRow
              key={view.face}
              view={view}
              checked={value.zones.includes(view.face)}
              item={value.items[view.face]}
              active={active === view.face}
              onToggle={mode === "zones" ? (on) => toggle(view.face, on) : undefined}
              onFile={(file) => void add(view, file)}
              onPlace={() => onActiveChange(active === view.face ? null : view.face)}
            />
          ))}
        </fieldset>
      ))}
      {value.zones.length === 0 && (
        <p className="text-sm text-ink-muted">{t(mode === "zones" ? "noZone" : "noZoneFiles")}</p>
      )}
      <p role="status" className="sr-only">
        {status}
      </p>

      {editing && editingItem && (
        <FaceEditor
          view={editing}
          item={editingItem}
          color={editing.side === "outside" ? colors.outside : colors.inside}
          onChange={(placement) => setItem(editing.face, (item) => ({ ...item, placement }))}
          onRemove={() => remove(editing.face)}
          onDone={() => onActiveChange(null)}
        />
      )}
    </section>
  );
}

function FaceRow({
  view,
  checked,
  item,
  active,
  onToggle,
  onFile,
  onPlace,
}: {
  view: FaceView;
  checked: boolean;
  item: FaceItem | undefined;
  active: boolean;
  /** Without it, the face is shown as ticked, by its name only. */
  onToggle?: (on: boolean) => void;
  onFile: (file: File) => void;
  onPlace: () => void;
}) {
  const t = useTranslations("BoxArtwork");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const name = t(`faces.${view.face}`);
  const title = (
    <>
      {name}
      {/* Isolated (FSI … PDI): the numbers keep their order in Arabic. */}
      <span className="ms-1.5 text-xs font-normal text-ink-muted">
        ⁨{Math.round(view.w)} × {Math.round(view.h)} mm⁩
      </span>
    </>
  );

  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-2.5 transition-colors",
        checked ? "border-brand-purple/40 bg-purple-tint/40" : "border-line bg-white",
      )}
      onDragOver={(event) => {
        if (checked) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (checked && file) onFile(file);
      }}
    >
      <div className="flex items-center gap-2.5">
        {onToggle && (
          <input
            id={`${id}-zone`}
            type="checkbox"
            checked={checked}
            onChange={(event) => onToggle(event.target.checked)}
            className="size-4 accent-brand-purple"
          />
        )}
        {/* A label only with a checkbox to name. */}
        {onToggle ? (
          <label htmlFor={`${id}-zone`} className="flex-1 text-sm font-medium">
            {title}
          </label>
        ) : (
          <p className="flex-1 text-sm font-medium">{title}</p>
        )}
      </div>
      {checked && (
        <div className={cn("mt-2 flex flex-wrap items-center gap-2", onToggle && "ps-6.5")}>
          <input
            ref={input}
            type="file"
            accept={accept.map((extension) => `.${extension}`).join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onFile(file);
              event.target.value = "";
            }}
            data-face={view.face}
          />
          <Button
            type="button"
            variant="outline"
            className="h-8 gap-1.5 px-2.5 text-[13px]"
            onClick={() => input.current?.click()}
            aria-label={t(item ? "replaceFor" : "uploadFor", { face: name })}
          >
            <FileUp className="size-3.5" aria-hidden />
            {t(item ? "replace" : "upload")}
          </Button>
          {item && (
            <Button
              type="button"
              variant={active ? "default" : "outline"}
              className="h-8 px-2.5 text-[13px]"
              aria-pressed={active}
              aria-label={t("placeFor", { face: name })}
              onClick={onPlace}
            >
              {t("place")}
            </Button>
          )}
          {item && (
            <p className="w-full truncate text-xs text-ink-muted">
              <bdi>{item.name}</bdi>
              {" · "}
              <span
                className={cn(item.status === "failed" && "font-medium text-red-700")}
                data-status={item.status}
              >
                {item.status === "uploading"
                  ? t("progress", { progress: item.progress })
                  : t(item.status === "done" ? "received" : "notSent")}
              </span>
            </p>
          )}
          {!item && <p className="w-full text-xs text-ink-muted">{t("formats")}</p>}
        </div>
      )}
    </div>
  );
}

function FaceEditor({
  view,
  item,
  color,
  onChange,
  onRemove,
  onDone,
}: {
  view: FaceView;
  item: FaceItem;
  color: string;
  onChange: (placement: Placement) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("BoxArtwork");
  const id = useId();
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; start: Placement; w: number; h: number } | null>(
    null,
  );
  const { placement } = item;
  const image = { w: item.width, h: item.height };
  const rect = placedRect(view, image, placement);
  const name = t(`faces.${view.face}`);
  // Tall faces (an étui's sides) stay within 320 px high.
  const width = `min(100%, ${Math.round((320 * view.w) / view.h)}px)`;
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    const box = frame.current?.getBoundingClientRect();
    if (!box) return;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      start: placement,
      w: box.width,
      h: box.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function dragMove(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current) return;
    onChange(
      moved(
        current.start,
        ((event.clientX - current.x) / current.w) * 100,
        ((event.clientY - current.y) / current.h) * 100,
      ),
    );
  }
  // Arrows move the picture on the face as drawn (left is left, in Arabic too).
  function keyMove(event: KeyboardEvent<HTMLButtonElement>) {
    const step = event.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    onChange(moved(placement, ...move));
  }
  const turn = (by: 90 | -90) =>
    onChange({ ...placement, rotation: ((placement.rotation + by + 360) % 360) as QuarterTurn });

  return (
    <div
      role="region"
      aria-label={t("editing", { face: name })}
      className="space-y-3 rounded-2xl border bg-white p-3"
    >
      <p className="text-sm font-semibold">{t("editing", { face: name })}</p>
      <div className="flex justify-center rounded-lg bg-paper p-3" dir="ltr">
        <div
          ref={frame}
          data-testid="face-preview"
          className="relative overflow-hidden shadow-sm ring-1 ring-line-strong"
          style={{ aspectRatio: `${view.w} / ${view.h}`, width, backgroundColor: color }}
        >
          <button
            type="button"
            aria-label={t("picture")}
            aria-describedby={`${id}-position`}
            className="absolute cursor-grab touch-none outline-offset-2 focus-visible:outline-2 focus-visible:outline-brand-purple active:cursor-grabbing"
            style={{
              left: percent(rect.cx - rect.w / 2, view.w),
              top: percent(rect.cy - rect.h / 2, view.h),
              width: percent(rect.w, view.w),
              height: percent(rect.h, view.h),
              transform: `rotate(${rect.rotation}deg)`,
            }}
            onPointerDown={startDrag}
            onPointerMove={dragMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onKeyDown={keyMove}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: URL */}
            <img src={item.url} alt="" draggable={false} className="size-full select-none" />
          </button>
          {/* The safe zone: what's outside it may be trimmed at the cut. */}
          <div
            aria-hidden
            className="pointer-events-none absolute border border-dashed border-brand-purple/70"
            style={{
              left: percent(safeMm, view.w),
              right: percent(safeMm, view.w),
              top: percent(safeMm, view.h),
              bottom: percent(safeMm, view.h),
            }}
          />
        </div>
      </div>
      <p id={`${id}-position`} className="text-xs text-ink-muted">
        {t("safeZone")}
      </p>

      <label className="block space-y-1">
        <span className="flex justify-between text-sm font-semibold">
          {t("size")}
          <span className="font-normal text-ink-muted">
            {t("sizeValue", { value: Math.round(placement.scale) })}
          </span>
        </span>
        <input
          type="range"
          min={minScale}
          max={maxScale}
          step={1}
          value={placement.scale}
          aria-valuetext={t("sizeValue", { value: Math.round(placement.scale) })}
          onChange={(event) =>
            onChange({ ...placement, scale: clampScale(Number(event.target.value)) })
          }
          className="w-full accent-brand-purple"
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-1.5 px-3 text-sm"
          onClick={() => turn(-90)}
        >
          <RotateCcw className="size-4" aria-hidden />
          {t("rotateLeft")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-1.5 px-3 text-sm"
          onClick={() => turn(90)}
        >
          <RotateCw className="size-4" aria-hidden />
          {t("rotateRight")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-1.5 px-3 text-sm"
          onClick={() => onChange(centred(placement))}
        >
          <Crosshair className="size-4" aria-hidden />
          {t("centre")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-1.5 px-3 text-sm"
          onClick={() => onChange(filled(view, image, placement))}
        >
          <Expand className="size-4" aria-hidden />
          {t("fill")}
        </Button>
      </div>
      <div className="flex flex-wrap justify-between gap-2 border-t pt-3">
        <Button
          type="button"
          variant="ghost"
          className="h-9 gap-1.5 px-3 text-sm text-red-700 hover:bg-red-50 hover:text-red-800"
          onClick={onRemove}
        >
          <Trash2 className="size-4" aria-hidden />
          {t("remove")}
        </Button>
        <Button type="button" className="h-9 px-4 text-sm" onClick={onDone}>
          {t("done")}
        </Button>
      </div>
    </div>
  );
}
