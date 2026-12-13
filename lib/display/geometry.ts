import { Box3, Matrix4, Quaternion, Vector3 } from "three";
import type { DisplayConfig, DisplayFace } from "./config.ts";

// The floor display's parts (docs/SUR-MESURE.md §4, Geometry): back, two sides with their top
// profile, the header (fronton), shelves with their front lips, the bottom band, and the base
// options. Pure maths, no React, tested like lib/box.
//
// Millimetres. Scene: y up, the front towards +z, centred on x and z, standing on y = 0.
// A part is a flat outline in its own plane (u right, v up as seen from its printed side, which
// faces its +z); its board fills z ∈ [−t, 0]. `assembled` places it in the scene; `flat` lays
// it printed side up on the floor, in a kit next to the others ("À plat").

export type Point = { x: number; y: number };

export type Part = {
  id: string;
  face?: DisplayFace;
  outline: Point[];
  w: number;
  h: number;
  assembled: Matrix4;
  flat: Matrix4;
};

/** Board thickness drawn in 3D (double cannelure): indicative, like the box allowances. */
export const boardMm = 5;
/** A recessed kick plate under the band ("avec plinthe"): its height and setback. */
export const plinth = { height: 60, setback: 30 };
/** Tilted shelves: front down, so products slide to the lip. */
export const tiltDegrees = 10;

const rect = (w: number, h: number): Point[] => [
  { x: 0, y: 0 },
  { x: w, y: 0 },
  { x: w, y: h },
  { x: 0, y: h },
];

/** Points along a circle from one angle to another (radians), centre (cx, cy). */
function arc(cx: number, cy: number, r: number, from: number, to: number, steps = 16): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / steps;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  });
}

/** The header: a rectangle, or with an arched top (rising by the sagitta in the middle). */
function headerOutline(shape: DisplayConfig["header"]["shape"], w: number, h: number): Point[] {
  if (shape === "droit") return rect(w, h);
  const sagitta = Math.min(0.4 * h, 0.25 * w);
  const half = w / 2;
  const radius = (sagitta * sagitta + half * half) / (2 * sagitta);
  const cy = h - radius;
  const start = Math.atan2(h - sagitta - cy, half);
  return [{ x: 0, y: 0 }, { x: w, y: 0 }, ...arc(w / 2, cy, radius, start, Math.PI - start, 24)];
}

/** Heights of the shelves' tops (mm), bottom first. */
export function shelfHeights(config: DisplayConfig) {
  const H = config.height * 10;
  const body = H - config.header.height * 10;
  const bottom = (config.base === "avec-plinthe" ? plinth.height : 0) + config.band * 10;
  const count = config.shelves.count;
  const evenly = (body - bottom) / count;
  // Manual spacing, kept so the top shelf leaves the smallest gap under the header.
  const largest = count > 1 ? (body - 150 - bottom) / (count - 1) : evenly;
  const gap =
    config.shelves.spacing === null
      ? evenly
      : Math.max(150, Math.min(config.shelves.spacing * 10, largest));
  return Array.from({ length: count }, (_, i) => bottom + i * gap);
}

/** A side seen from outside, the back on the left (the right side is drawn mirrored). */
function sideOutline(config: DisplayConfig, top: number, highestShelf: number): Point[] {
  const D = config.depth * 10;
  switch (config.sideTop) {
    case "droit":
      return rect(D, top);
    case "arrondi": {
      const r = Math.min(0.45 * D, 0.25 * top);
      return [
        { x: 0, y: 0 },
        { x: D, y: 0 },
        ...arc(D - r, top - r, r, 0, Math.PI / 2),
        { x: 0, y: top },
      ];
    }
    case "descendant-avant": {
      // Down towards the front, but never below the top shelf's lip.
      const room = top - (highestShelf + config.shelves.lip * 10 + 20);
      const drop = Math.max(0, Math.min(0.5 * D, room));
      return [
        { x: 0, y: 0 },
        { x: D, y: 0 },
        { x: D, y: top - drop },
        { x: 0, y: top },
      ];
    }
  }
}

const mirrored = (outline: Point[], w: number) =>
  outline.map((p) => ({ x: w - p.x, y: p.y })).reverse();

function bounds(outline: Point[]) {
  return {
    w: Math.max(...outline.map((p) => p.x)) - Math.min(...outline.map((p) => p.x)),
    h: Math.max(...outline.map((p) => p.y)) - Math.min(...outline.map((p) => p.y)),
  };
}

/** A part's frame: origin, its u (right) and v (up); its printed side faces right × up. */
function frame(origin: [number, number, number], right: Vector3, up: Vector3) {
  const normal = new Vector3().crossVectors(right, up);
  return new Matrix4().makeBasis(right, up, normal).setPosition(...origin);
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** The outline of each printable face as seen (mm), for the artwork, the texture and templates. */
export function faceOutlines(config: DisplayConfig) {
  const parts = displayParts(config);
  const outlines = {} as Record<DisplayFace, { outline: Point[]; w: number; h: number }>;
  for (const part of parts) {
    if (part.face && !outlines[part.face]) {
      outlines[part.face] = { outline: part.outline, w: part.w, h: part.h };
    }
  }
  return outlines;
}

export function displayParts(config: DisplayConfig): Part[] {
  const t = boardMm;
  const H = config.height * 10;
  const W = config.width * 10;
  const D = config.depth * 10;
  const top = H - config.header.height * 10;
  const inner = W - 2 * t;
  const shelves = shelfHeights(config);
  const lip = config.shelves.lip * 10;
  const bandBottom = config.base === "avec-plinthe" ? plinth.height : 0;
  const side = sideOutline(config, top, shelves.at(-1) ?? 0);
  const parts: Omit<Part, "w" | "h" | "flat">[] = [];
  const back = new Vector3(0, 0, -1);

  parts.push({
    id: "back",
    outline: rect(inner, top),
    assembled: frame([-W / 2 + t, 0, -D / 2 + t], X, Y),
  });
  parts.push({
    id: "header",
    face: "fronton",
    outline: headerOutline(config.header.shape, W, config.header.height * 10),
    assembled: frame([-W / 2, top, -D / 2 + 2 * t], X, Y),
  });
  // The left side seen from outside has the back on its left; the right side, on its right.
  parts.push({
    id: "side-left",
    face: "cote-gauche",
    outline: side,
    assembled: frame([-W / 2, 0, -D / 2], Z, Y),
  });
  parts.push({
    id: "side-right",
    face: "cote-droit",
    outline: mirrored(side, D),
    assembled: frame([W / 2, 0, D / 2], back, Y),
  });
  parts.push({
    id: "band",
    face: "bandeau-bas",
    outline: rect(inner, config.band * 10),
    assembled: frame([-W / 2 + t, bandBottom, D / 2], X, Y),
  });
  if (config.base === "avec-plinthe") {
    parts.push({
      id: "plinth",
      outline: rect(inner, plinth.height),
      assembled: frame([-W / 2 + t, 0, D / 2 - plinth.setback], X, Y),
    });
  }
  if (config.base === "renforce") {
    // A floor plate and a rib across the middle, under the bottom shelf.
    parts.push({
      id: "base-plate",
      outline: rect(inner, D - 2 * t),
      assembled: frame([-W / 2 + t, t, D / 2 - t], X, back),
    });
    parts.push({
      id: "base-rib",
      outline: rect(inner, Math.max(t, (shelves[0] ?? t) - 2 * t)),
      assembled: frame([-W / 2 + t, t, 0], X, Y),
    });
  }
  shelves.forEach((y, index) => {
    // Tilted: turned around the front edge, so the back rises and the front stays put.
    const tilt = config.shelves.tilted
      ? new Matrix4()
          .makeTranslation(0, y, D / 2 - t)
          .multiply(new Matrix4().makeRotationX((tiltDegrees * Math.PI) / 180))
          .multiply(new Matrix4().makeTranslation(0, -y, -(D / 2 - t)))
      : new Matrix4();
    parts.push({
      id: `shelf-${index + 1}`,
      outline: rect(inner, D - 2 * t),
      assembled: tilt.clone().multiply(frame([-W / 2 + t, y, D / 2 - t], X, back)),
    });
    parts.push({
      id: `lip-${index + 1}`,
      face: "rebords",
      outline: rect(inner, lip),
      assembled: tilt.clone().multiply(frame([-W / 2 + t, y, D / 2], X, Y)),
    });
  });

  return layoutFlat(parts.map((part) => ({ ...part, ...bounds(part.outline) })));
}

/**
 * "À plat": every part lying printed side up, in rows from the largest, the kit centred where
 * the display stands. Up on the part points away from the viewer.
 */
function layoutFlat(parts: Omit<Part, "flat">[]): Part[] {
  const gap = 40;
  const rowWidth = Math.max(...parts.map((part) => part.w), 2400);
  const order = [...parts].sort((a, b) => b.h - a.h);
  const placed = new Map<string, { x: number; z: number }>();
  let x = 0;
  let z = 0;
  let rowDepth = 0;
  for (const part of order) {
    if (x > 0 && x + part.w > rowWidth) {
      x = 0;
      z -= rowDepth + gap;
      rowDepth = 0;
    }
    // The part's origin is its near-left corner; it extends to −z by its height.
    placed.set(part.id, { x, z });
    x += part.w + gap;
    rowDepth = Math.max(rowDepth, part.h);
  }
  const width = Math.max(...order.map((part) => placed.get(part.id)!.x + part.w));
  const depth = Math.max(...order.map((part) => part.h - placed.get(part.id)!.z));
  return parts.map((part) => {
    const at = placed.get(part.id)!;
    const flat = frame([at.x - width / 2, boardMm, at.z + depth / 2], X, new Vector3(0, 0, -1));
    return { ...part, flat };
  });
}

const smooth = (k: number) => k * k * (3 - 2 * k);

/**
 * A part between flat (0) and assembled (1): moved and turned on the way, lifted in the middle
 * so the parts don't cross each other.
 */
export function partMatrix(part: Part, k: number, lift: number) {
  if (k >= 1) return part.assembled.clone();
  if (k <= 0) return part.flat.clone();
  const e = smooth(k);
  const [p0, q0, s0] = [new Vector3(), new Quaternion(), new Vector3()];
  const [p1, q1, s1] = [new Vector3(), new Quaternion(), new Vector3()];
  part.flat.decompose(p0, q0, s0);
  part.assembled.decompose(p1, q1, s1);
  const position = p0.lerp(p1, e);
  position.y += Math.sin(Math.PI * e) * lift;
  return new Matrix4().compose(position, q0.slerp(q1, e), new Vector3(1, 1, 1));
}

/** Bounding box of the display (mm) at this stage of assembly. */
export function displayBounds(parts: Part[], k: number, lift: number) {
  const box = new Box3();
  for (const part of parts) {
    const matrix = partMatrix(part, k, lift);
    for (const p of part.outline) {
      for (const z of [0, -boardMm])
        box.expandByPoint(new Vector3(p.x, p.y, z).applyMatrix4(matrix));
    }
  }
  return box;
}
