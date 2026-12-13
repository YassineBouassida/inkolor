import { escapeHtml } from "../email.ts";
import type { DisplayConfig } from "./config.ts";
import {
  boardMm,
  displayParts,
  plinth,
  shelfHeights,
  tiltDegrees,
  type Point,
} from "./geometry.ts";

// The floor display as a dimensioned drawing for the quote (docs/SUR-MESURE.md §4): front view
// and side view at 1:10, sizes in cm. No production dieline: the shop draws it.

export type DrawingOptions = { title: string; date: Date };

const margin = 260; // mm (drawing units), room for the dimensions
const between = 500;
const n = (value: number) => Number(value.toFixed(1));
const cm = (mm: number) => `${Math.round(mm / 10)} cm`;

/** A horizontal dimension at height y (drawing units, y down), text under it. */
function horizontal(x1: number, x2: number, y: number, label: string) {
  return [
    `<path d="M${n(x1)},${n(y)} H${n(x2)} M${n(x1)},${n(y - 40)} V${n(y + 40)} M${n(x2)},${n(y - 40)} V${n(y + 40)}" class="dim"/>`,
    `<text x="${n((x1 + x2) / 2)}" y="${n(y + 95)}" class="dimtext">${label}</text>`,
  ].join("");
}

/** A vertical dimension at x, text beside it (left or right). */
function vertical(x: number, y1: number, y2: number, label: string, side: "left" | "right") {
  const tx = side === "left" ? x - 50 : x + 50;
  const ty = (y1 + y2) / 2;
  return [
    `<path d="M${n(x)},${n(y1)} V${n(y2)} M${n(x - 40)},${n(y1)} H${n(x + 40)} M${n(x - 40)},${n(y2)} H${n(x + 40)}" class="dim"/>`,
    `<text x="${n(tx)}" y="${n(ty)}" class="dimtext" transform="rotate(-90 ${n(tx)} ${n(ty)})">${label}</text>`,
  ].join("");
}

export function displaySVG(config: DisplayConfig, options: DrawingOptions) {
  const t = boardMm;
  const H = config.height * 10;
  const W = config.width * 10;
  const D = config.depth * 10;
  const hh = config.header.height * 10;
  const top = H - hh;
  const band = config.band * 10;
  const lip = config.shelves.lip * 10;
  const bandBottom = config.base === "avec-plinthe" ? plinth.height : 0;
  const shelves = shelfHeights(config);
  const parts = displayParts(config);
  const outline = (id: string) => parts.find((part) => part.id === id)!.outline;

  // At least wide enough for the caption under a narrow display.
  const width = Math.max(margin + W + between + D + margin, 2200);
  const height = margin + H + margin + 360;
  const floor = margin + H;
  // Front view: x from its left edge; side view: x from the back.
  const fx = (x: number) => margin + x;
  const sx = (x: number) => margin + W + between + x;
  const y = (value: number) => floor - value;
  const polygon = (points: Point[], dx: (x: number) => number, ox: number, oy: number) =>
    points.map((p) => `${n(dx(ox + p.x))},${n(y(oy + p.y))}`).join(" ");
  const box = (x: number, y0: number, w: number, h: number, cls: string) =>
    `<rect x="${n(x)}" y="${n(y(y0 + h))}" width="${n(w)}" height="${n(h)}" class="${cls}"/>`;

  const front = [
    box(fx(t), 0, W - 2 * t, top, "back"),
    box(fx(0), 0, t, top, "part"),
    box(fx(W - t), 0, t, top, "part"),
    `<polygon points="${polygon(outline("header"), fx, 0, top)}" class="printed"/>`,
    box(fx(t), bandBottom, W - 2 * t, band, "printed"),
    ...(config.base === "avec-plinthe" ? [box(fx(t), 0, W - 2 * t, plinth.height, "part")] : []),
    ...shelves.flatMap((shelf) => [
      box(fx(t), shelf - t, W - 2 * t, t, "part"),
      box(fx(t), shelf, W - 2 * t, lip, "printed"),
    ]),
    horizontal(fx(0), fx(W), floor + 120, cm(W)),
    vertical(fx(0) - 120, y(0), y(H), cm(H), "left"),
    vertical(fx(W) + 120, y(top), y(H), cm(hh), "right"),
    vertical(fx(W) + 120, y(bandBottom), y(bandBottom + band), cm(band), "right"),
    ...(shelves.length > 1
      ? [vertical(fx(W) + 120, y(shelves[0]), y(shelves[1]), cm(shelves[1] - shelves[0]), "right")]
      : []),
  ];

  // Side view from the left: the back on the left, the front on the right.
  const tilt = config.shelves.tilted ? Math.tan((tiltDegrees * Math.PI) / 180) : 0;
  const side = [
    `<polygon points="${polygon(outline("side-left"), sx, 0, 0)}" class="printed"/>`,
    box(sx(t), top, t, hh, "part"),
    box(sx(D - t), bandBottom, t, band, "part"),
    ...shelves.flatMap((shelf) => {
      // Tilted shelves rise towards the back.
      const rise = (D - 2 * t) * tilt;
      return [
        `<path d="M${n(sx(t))},${n(y(shelf + rise))} L${n(sx(D - t))},${n(y(shelf))}" class="shelf"/>`,
        `<path d="M${n(sx(D - t / 2))},${n(y(shelf))} V${n(y(shelf + lip))}" class="shelf"/>`,
      ];
    }),
    horizontal(sx(0), sx(D), floor + 120, cm(D)),
    vertical(sx(D) + 120, y(shelves.at(-1) ?? 0), y(shelves.at(-1)! + lip), cm(lip), "right"),
  ];

  const day = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeZone: "Africa/Tunis",
  }).format(options.date);
  const titleY = floor + 330;
  const text = escapeHtml;
  const lines = [
    `<text x="${margin}" y="${titleY}" class="title">${text(options.title)}</text>`,
    `<text x="${margin}" y="${titleY + 75}" class="meta">Hauteur ${config.height} × largeur ${config.width} × profondeur ${config.depth} cm · ${config.shelves.count} étages${config.shelves.tilted ? " inclinés" : ""} · ${text(day)}</text>`,
    `<text x="${margin}" y="${titleY + 140}" class="meta">Vue de face et vue de côté, échelle 1:10, cotes en cm. Violet : faces imprimables.</text>`,
    `<text x="${margin}" y="${titleY + 200}" class="meta">Schéma indicatif : le plan de production est établi par INK'OLORS.</text>`,
  ];

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width / 10)}mm" height="${n((height + 200) / 10)}mm" viewBox="0 0 ${n(width)} ${n(height + 200)}">`,
    "<style>",
    ".back{fill:#efe6d8;stroke:#5c5560;stroke-width:3}",
    ".part{fill:#d9c3a1;stroke:#5c5560;stroke-width:3}",
    ".printed{fill:#f4ecf6;stroke:#6c1878;stroke-width:4}",
    ".shelf{fill:none;stroke:#1e1a21;stroke-width:6}",
    ".dim{fill:none;stroke:#5c5560;stroke-width:3}",
    ".dimtext{font:50px Arial,sans-serif;fill:#1e1a21;text-anchor:middle}",
    ".title{font:bold 60px Arial,sans-serif;fill:#1e1a21}",
    ".meta{font:40px Arial,sans-serif;fill:#5c5560}",
    "</style>",
    `<g id="front">${front.join("")}</g>`,
    `<g id="side">${side.join("")}</g>`,
    `<g id="title">${lines.join("")}</g>`,
    "</svg>",
  ].join("\n");
}
