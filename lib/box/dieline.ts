import { layoutFlat } from "./layout.ts";
import type { BoxDims, BoxModel, Face, FlatPanel, Point, Rect } from "./types.ts";

// dieline(): what the cutting table needs. Every panel edge is split where another panel's
// corner touches it; a piece that belongs to two panels is a crease (a fold), a piece that
// belongs to one is cut. Cut pieces are chained into closed outlines.

export type Path = Point[];

export type Dieline = {
  panels: FlatPanel[];
  cut: Path[];
  crease: Path[];
  /** Printed faces, and the same rectangles grown by the bleed. */
  faces: Partial<Record<Face, Rect>>;
  bleed: Partial<Record<Face, Rect>>;
  flatSize: { w: number; h: number };
};

const epsilon = 1e-6;
const key = (p: Point) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
const segmentKey = (a: Point, b: Point) => [key(a), key(b)].sort().join("|");

/** Splits a→b at the points lying on it (strictly between its ends). */
function split(a: Point, b: Point, points: Point[]): Point[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  const inside = points
    .map((p) => {
      const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2;
      const cross = (p.x - a.x) * dy - (p.y - a.y) * dx;
      return { p, t, off: Math.abs(cross) / Math.sqrt(length2) };
    })
    .filter(({ t, off }) => off < 1e-4 && t > epsilon && t < 1 - epsilon)
    .sort((m, n) => m.t - n.t)
    .map(({ p }) => p);
  return [a, ...inside, b];
}

/** Joins segments sharing ends into polylines (closed outlines repeat their first point). */
function chain(segments: [Point, Point][]): Path[] {
  const unused = new Set(segments.map((_, index) => index));
  const byPoint = new Map<string, number[]>();
  segments.forEach(([a, b], index) => {
    for (const p of [a, b]) byPoint.set(key(p), [...(byPoint.get(key(p)) ?? []), index]);
  });
  const paths: Path[] = [];
  for (const start of segments.keys()) {
    if (!unused.has(start)) continue;
    unused.delete(start);
    const path = [...segments[start]];
    for (;;) {
      const end = path[path.length - 1];
      const next = (byPoint.get(key(end)) ?? []).find((index) => unused.has(index));
      if (next === undefined) break;
      unused.delete(next);
      const [a, b] = segments[next];
      path.push(key(a) === key(end) ? b : a);
    }
    paths.push(path);
  }
  return paths;
}

export function dieline(model: BoxModel, dims: BoxDims, { bleedMm = 3 } = {}): Dieline {
  const { panels, flatSize } = layoutFlat(model, dims);
  const vertices = panels.flatMap((panel) => panel.polygon);

  const pieces = new Map<string, { a: Point; b: Point; count: number }>();
  for (const panel of panels) {
    const ring = panel.polygon;
    ring.forEach((a, index) => {
      const b = ring[(index + 1) % ring.length];
      const points = split(a, b, vertices);
      for (let i = 0; i < points.length - 1; i++) {
        const k = segmentKey(points[i], points[i + 1]);
        const known = pieces.get(k);
        if (known) known.count++;
        else pieces.set(k, { a: points[i], b: points[i + 1], count: 1 });
      }
    });
  }
  const all = [...pieces.values()];
  const overlap = all.find((piece) => piece.count > 2);
  if (overlap) throw new Error(`${model.id}: panels overlap at ${key(overlap.a)}`);

  const faces: Dieline["faces"] = {};
  const bleed: Dieline["bleed"] = {};
  for (const panel of panels) {
    // The inside face is the same rectangle, printed on the back of the board.
    for (const face of [panel.def.face, panel.def.faceInside]) {
      if (!face) continue;
      faces[face] = panel.rect;
      bleed[face] = {
        x: panel.rect.x - bleedMm,
        y: panel.rect.y - bleedMm,
        w: panel.rect.w + 2 * bleedMm,
        h: panel.rect.h + 2 * bleedMm,
      };
    }
  }

  return {
    panels,
    cut: chain(all.filter((piece) => piece.count === 1).map((piece) => [piece.a, piece.b])),
    crease: all.filter((piece) => piece.count === 2).map((piece) => [piece.a, piece.b]),
    faces,
    bleed,
    flatSize,
  };
}
