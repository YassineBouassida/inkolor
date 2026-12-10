"use client";

import { useId, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { ratioMatches, type PreviewModel } from "@/lib/forms/preview";

// "What am I ordering": the format to scale with trim, bleed and safe zone (docs/PRODUCT-FORMS.md
// §4). Drawn in mm; strokes don't scale so a 50 mm sticker and a 3 m banner look alike. Labels are
// HTML under the drawing. No editing: there is no 2D design editor on this site.

export type PreviewArtwork = { pages: { url: string; width: number; height: number }[] };

const personHeightMm = 1700;
const personWidthMm = 450;

export function FormatPreview({
  model,
  artwork,
  className,
}: {
  model: PreviewModel;
  artwork?: PreviewArtwork;
  className?: string;
}) {
  const t = useTranslations("Preview");
  const units = useTranslations("ProductForm.units");
  const [side, setSide] = useState<0 | 1>(0);
  const clipId = `preview-trim-${useId()}`;
  const { widthMm: w, heightMm: h, bleedMm, safeMm, wrapMm } = model;

  // Space around the trim: bleed, or the canvas edges that wrap around the frame.
  const margin = Math.max(bleedMm, wrapMm);
  const person = model.shape === "wall";
  const boxW = w + 2 * margin + (person ? personWidthMm + 200 : 0);
  const boxH = Math.max(h + 2 * margin, person ? personHeightMm : 0);
  const unit = Math.max(boxW, boxH) / 300; // ≈ one screen pixel at the preview's size
  const x0 = margin;
  const y0 = boxH - h - margin;

  const factor = model.unit === "cm" ? 10 : 1;
  const sizeLabel = t("size", {
    w: formatNumber(w / factor),
    h: formatNumber(h / factor),
    unit: units(model.unit),
  });

  const page = artwork?.pages[Math.min(side, artwork.pages.length - 1)];
  const mismatch = page ? !ratioMatches(model, page.width, page.height) : false;
  const round = model.shape === "round" || model.shape === "oval";
  const radius = model.shape === "die-cut" ? Math.min(w, h) * 0.25 : model.cornerRadiusMm;

  const outline = (inset: number, props: React.SVGProps<SVGRectElement & SVGEllipseElement>) =>
    round ? (
      <ellipse cx={x0 + w / 2} cy={y0 + h / 2} rx={w / 2 - inset} ry={h / 2 - inset} {...props} />
    ) : (
      <rect
        x={x0 + inset}
        y={y0 + inset}
        width={Math.max(0, w - 2 * inset)}
        height={Math.max(0, h - 2 * inset)}
        rx={Math.max(0, radius - inset)}
        {...props}
      />
    );
  const stroke = { vectorEffect: "non-scaling-stroke" as const, fill: "none" };

  const notes = [
    model.panels > 1 && t("fold", { panels: model.panels }),
    model.binding && t("spine"),
    model.eyelets && t("eyelets"),
    wrapMm > 0 && t("wrap", { mm: wrapMm }),
    model.bottomZoneMm > 0 && t("bottomZone", { mm: model.bottomZoneMm }),
    person && t("person"),
    model.cutLine && t("cutLine"),
  ].filter((note): note is string => !!note);

  return (
    <figure className={cn("space-y-3", className)}>
      {model.sides === 2 && (
        <div
          role="group"
          aria-label={t("side")}
          className="flex gap-1 rounded-lg bg-purple-tint p-1 text-sm font-semibold"
        >
          {([0, 1] as const).map((index) => (
            <button
              key={index}
              type="button"
              aria-pressed={side === index}
              onClick={() => setSide(index)}
              className="flex-1 rounded-md px-3 py-1.5 aria-pressed:bg-white aria-pressed:text-brand-purple"
            >
              {index === 0 ? t("front") : t("back")}
            </button>
          ))}
        </div>
      )}
      <div className="flex justify-center rounded-xl bg-paper p-4">
        <svg
          role="img"
          aria-label={t("label", { size: sizeLabel })}
          viewBox={`${-4 * unit} ${-4 * unit} ${boxW + 8 * unit} ${boxH + 8 * unit}`}
          className="h-auto max-h-60 w-full"
          preserveAspectRatio="xMidYMid meet"
        >
          {wrapMm > 0 && (
            <rect
              x={0}
              y={y0 - wrapMm}
              width={w + 2 * wrapMm}
              height={h + 2 * wrapMm}
              className="fill-line"
            />
          )}
          {outline(0, { className: "fill-white" })}
          {page && (
            <>
              <clipPath id={clipId}>{outline(-bleedMm, {})}</clipPath>
              <image
                href={page.url}
                x={x0 - bleedMm}
                y={y0 - bleedMm}
                width={w + 2 * bleedMm}
                height={h + 2 * bleedMm}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#${clipId})`}
              />
            </>
          )}
          {model.shape === "folded" &&
            Array.from({ length: model.panels - 1 }, (_, i) => {
              const x = x0 + ((i + 1) * w) / model.panels;
              return (
                <line
                  key={i}
                  x1={x}
                  y1={y0}
                  x2={x}
                  y2={y0 + h}
                  {...stroke}
                  className="stroke-ink-muted"
                  strokeDasharray="6 4"
                />
              );
            })}
          {model.shape === "book" &&
            (model.binding === "spirale" ? (
              Array.from({ length: Math.max(2, Math.round(h / 12)) }, (_, i) => (
                <circle
                  key={i}
                  cx={x0 + 4 * unit}
                  cy={y0 + ((i + 0.5) * h) / Math.max(2, Math.round(h / 12))}
                  r={1.6 * unit}
                  className="fill-ink-muted"
                />
              ))
            ) : (
              <rect
                x={x0}
                y={y0}
                width={Math.max(3, w * 0.025)}
                height={h}
                className="fill-brand-purple/25"
              />
            ))}
          {model.shape === "envelope" && (
            <polyline
              points={`${x0},${y0} ${x0 + w / 2},${y0 + h * 0.45} ${x0 + w},${y0}`}
              {...stroke}
              className="stroke-ink-muted"
            />
          )}
          {model.shape === "rollup" && model.bottomZoneMm > 0 && (
            <rect
              x={x0}
              y={y0 + h - model.bottomZoneMm}
              width={w}
              height={model.bottomZoneMm}
              className="fill-ink/15"
            />
          )}
          {model.eyelets &&
            eyeletPositions(w, h).map(([x, y], i) => (
              <circle key={i} cx={x0 + x} cy={y0 + y} r={2.5 * unit} className="fill-ink-soft" />
            ))}
          {/* Trim, then bleed (dashed red) and safe zone (dashed grey). */}
          {outline(0, {
            ...stroke,
            className: cn("stroke-ink", mismatch && "stroke-amber-500"),
            strokeWidth: mismatch ? 3 : 1.5,
          })}
          {bleedMm > 0 &&
            outline(-bleedMm, {
              ...stroke,
              className: "stroke-destructive",
              strokeDasharray: "5 4",
            })}
          {safeMm !== null &&
            safeMm > 0 &&
            outline(safeMm, { ...stroke, className: "stroke-ink-muted", strokeDasharray: "3 3" })}
          {model.cutLine &&
            outline(-bleedMm / 2, {
              ...stroke,
              className: "stroke-brand-magenta",
              strokeDasharray: "1 3",
            })}
          {person && <Person x={w + 2 * margin + 200} y={boxH - personHeightMm} />}
        </svg>
      </div>
      <figcaption className="space-y-2 text-[13px] text-ink-soft">
        <p className="text-sm font-semibold text-ink" dir="ltr">
          {sizeLabel}
        </p>
        <ul className="space-y-1">
          <Legend swatch="border-ink border-solid">{t("trim")}</Legend>
          {bleedMm > 0 && (
            <Legend swatch="border-destructive border-dashed">{t("bleed", { mm: bleedMm })}</Legend>
          )}
          {safeMm !== null && safeMm > 0 && (
            <Legend swatch="border-ink-muted border-dashed">{t("safe", { mm: safeMm })}</Legend>
          )}
          {notes.map((note) => (
            <li key={note} className="ps-6">
              {note}
            </li>
          ))}
        </ul>
        {mismatch && (
          <p className="flex gap-2 rounded-lg bg-amber-50 p-2 text-ink ring-1 ring-amber-500">
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            {t("ratioMismatch")}
          </p>
        )}
        <p className="text-ink-muted">{t("note")}</p>
      </figcaption>
    </figure>
  );
}

function Legend({ swatch, children }: { swatch: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden className={cn("inline-block h-0 w-4 border-t-2", swatch)} />
      {children}
    </li>
  );
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Eyelets in the corners and about every 50 cm along the edges, 25 mm in. */
function eyeletPositions(w: number, h: number) {
  const inset = 25;
  const along = (length: number) => {
    const count = Math.max(1, Math.round((length - 2 * inset) / 500));
    return Array.from({ length: count + 1 }, (_, i) => inset + (i * (length - 2 * inset)) / count);
  };
  const xs = along(w);
  const ys = along(h);
  const points: [number, number][] = [];
  for (const x of xs) points.push([x, inset], [x, h - inset]);
  for (const y of ys.slice(1, -1)) points.push([inset, y], [w - inset, y]);
  return points;
}

/** A 1.70 m figure standing next to a wall, for scale. */
function Person({ x, y }: { x: number; y: number }) {
  const s = personHeightMm / 170;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} className="fill-ink-muted">
      <circle cx={22} cy={12} r={11} />
      <path d="M8 28h28l6 60h-10l-2 82h-10l-2-60h-4l-2 60h-10l-2-82H2z" />
    </g>
  );
}
