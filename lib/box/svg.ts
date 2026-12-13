import { escapeHtml } from "../email.ts";
import type { Dieline, Path } from "./dieline.ts";
import type { Face } from "./types.ts";

// toSVG(): the dieline as a drawing at 1:1 (sizes in mm), layered like a technical plan
// (docs/SUR-MESURE.md §3): printed faces, bleed, creases (dashed), cut (red), overall
// dimensions and a title block. Indicative: the shop validates the production dieline.

export type SvgOptions = {
  /** "Boîte d'expédition à rabat (FEFCO 0427)". */
  title: string;
  /** Inner dimensions, for the title block. */
  dims: { L: number; W: number; H: number };
  date: Date;
  faceLabels?: Partial<Record<Face, string>>;
};

const defaultFaceLabels: Record<Face, string> = {
  top: "Dessus",
  front: "Face avant",
  back: "Arrière",
  left: "Gauche",
  right: "Droite",
  bottom: "Dessous",
  "inside-top": "Intérieur couvercle",
};

const margin = 25;
const titleHeight = 32;
const n = (value: number) => Number(value.toFixed(2));
const mm = (value: number) => `${Math.round(value)} mm`;

export function toSVG(dieline: Dieline, options: SvgOptions) {
  const { w, h } = dieline.flatSize;
  const width = w + 2 * margin;
  const height = h + 2 * margin + titleHeight;
  // Flat layout is y-up; SVG is y-down. The layout is seen from the inside of the board (z up
  // while folding); a dieline is read from the printed side, so x is mirrored.
  const x = (value: number) => n(margin + w - value);
  const y = (value: number) => n(margin + h - value);
  const points = (path: Path) => path.map((p) => `${x(p.x)},${y(p.y)}`).join(" ");
  const labels = { ...defaultFaceLabels, ...options.faceLabels };
  const text = (value: string) => escapeHtml(value);

  // A face printed on the back of the board (inside of a lid) shares its panel's rectangle: one
  // more label under the first, marked "verso".
  const inside = new Set(dieline.panels.map((panel) => panel.def.faceInside));
  const faces = (Object.keys(dieline.faces) as Face[]).map((face) => {
    const rect = dieline.faces[face]!;
    const bleed = dieline.bleed[face]!;
    if (inside.has(face)) {
      return `<text x="${x(rect.x + rect.w / 2)}" y="${n(y(rect.y + rect.h / 2) + 6)}" class="label">${text(labels[face])} (verso)</text>`;
    }
    return [
      `<rect x="${x(bleed.x + bleed.w)}" y="${y(bleed.y + bleed.h)}" width="${n(bleed.w)}" height="${n(bleed.h)}" class="bleed"/>`,
      `<rect x="${x(rect.x + rect.w)}" y="${y(rect.y + rect.h)}" width="${n(rect.w)}" height="${n(rect.h)}" class="face"/>`,
      `<text x="${x(rect.x + rect.w / 2)}" y="${y(rect.y + rect.h / 2)}" class="label">${text(labels[face])}</text>`,
    ].join("");
  });

  const dimension = [
    // Overall width under the blank, overall height on its left (x(w + 10): mirrored).
    `<path d="M${x(0)},${y(-10)} H${x(w)} M${x(0)},${y(-6)} V${y(-14)} M${x(w)},${y(-6)} V${y(-14)}" class="dim"/>`,
    `<text x="${x(w / 2)}" y="${n(y(-10) + 5)}" class="dimtext">${mm(w)}</text>`,
    `<path d="M${x(w + 10)},${y(0)} V${y(h)} M${x(w + 6)},${y(0)} H${x(w + 14)} M${x(w + 6)},${y(h)} H${x(w + 14)}" class="dim"/>`,
    `<text x="${n(x(w + 10) - 3)}" y="${y(h / 2)}" class="dimtext" transform="rotate(-90 ${n(x(w + 10) - 3)} ${y(h / 2)})">${mm(h)}</text>`,
  ];

  const day = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeZone: "Africa/Tunis",
  }).format(options.date);
  const titleY = n(margin * 2 + h);
  const title = [
    `<text x="${margin}" y="${titleY}" class="title">${text(options.title)}</text>`,
    `<text x="${margin}" y="${n(titleY + 7)}" class="meta">Intérieur ${options.dims.L} × ${options.dims.W} × ${options.dims.H} mm · à plat ${mm(w)} × ${mm(h)} · ${text(day)}</text>`,
    `<text x="${margin}" y="${n(titleY + 13)}" class="meta">Vu côté impression. Schéma indicatif : le tracé de production est validé par INK'OLORS.</text>`,
    `<text x="${margin}" y="${n(titleY + 19)}" class="meta">Rouge : découpe · Pointillés : rainage (pli) · Violet : zones imprimées et fond perdu.</text>`,
  ];

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}mm" height="${n(height)}mm" viewBox="0 0 ${n(width)} ${n(height)}">`,
    "<style>",
    ".face{fill:#f4ecf6;stroke:none}",
    ".bleed{fill:none;stroke:#c9709f;stroke-width:0.2;stroke-dasharray:1 1}",
    ".label{font:4px Arial,sans-serif;fill:#6c1878;text-anchor:middle;dominant-baseline:middle}",
    ".crease{fill:none;stroke:#1e1a21;stroke-width:0.3;stroke-dasharray:3 2}",
    ".cut{fill:none;stroke:#d40000;stroke-width:0.4;stroke-linejoin:round}",
    ".dim{fill:none;stroke:#5c5560;stroke-width:0.25}",
    ".dimtext{font:4px Arial,sans-serif;fill:#5c5560;text-anchor:middle}",
    ".title{font:bold 5px Arial,sans-serif;fill:#1e1a21}",
    ".meta{font:3.5px Arial,sans-serif;fill:#5c5560}",
    "</style>",
    `<g id="faces">${faces.join("")}</g>`,
    `<g id="crease">${dieline.crease.map((path) => `<polyline points="${points(path)}" class="crease"/>`).join("")}</g>`,
    `<g id="cut">${dieline.cut.map((path) => `<polyline points="${points(path)}" class="cut"/>`).join("")}</g>`,
    `<g id="dimensions">${dimension.join("")}</g>`,
    `<g id="title">${title.join("")}</g>`,
    "</svg>",
  ].join("\n");
}
