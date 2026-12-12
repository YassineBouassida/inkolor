import { evaluate } from "./expr.ts";
import type { BoxDims, BoxModel, FlatPanel, PanelDef, Point, Rect } from "./types.ts";

// layoutFlat(): the panels laid out flat (the blank before folding), by walking the tree from
// the root. y points up; the dieline turns it into SVG's y-down at the end.

function outline(length: number, depth: number, def: PanelDef, cut: number): Point[] {
  // In a frame where the hinge runs along y = 0 from x = 0 to `length` and the free end is at
  // y = depth. Counter-clockwise.
  const a = Math.max(0, Math.min(cut, length / 2 - 0.01, depth - 0.01));
  if (def.shape === "taper" && a > 0) {
    return [
      { x: 0, y: 0 },
      { x: length, y: 0 },
      { x: length - a, y: depth },
      { x: a, y: depth },
    ];
  }
  if (def.shape === "tuck" && a > 0) {
    const steps = 8;
    const arc = (cx: number, from: number) =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const angle = from + (Math.PI / 2) * (i / steps);
        return { x: cx + a * Math.cos(angle), y: depth - a + a * Math.sin(angle) };
      });
    return [{ x: 0, y: 0 }, { x: length, y: 0 }, ...arc(length - a, 0), ...arc(a, Math.PI / 2)];
  }
  return [
    { x: 0, y: 0 },
    { x: length, y: 0 },
    { x: length, y: depth },
    { x: 0, y: depth },
  ];
}

/** The panel's outline placed in its rectangle, with the hinge on the side facing its parent. */
function polygon(rect: Rect, def: PanelDef, cut: number): Point[] {
  const { x, y, w, h } = rect;
  switch (def.edge) {
    case undefined:
    case "top":
      return outline(w, h, def, cut).map((p) => ({ x: x + p.x, y: y + p.y }));
    case "bottom":
      // Mirrored (hinge on top): reverse to stay counter-clockwise.
      return outline(w, h, def, cut)
        .map((p) => ({ x: x + p.x, y: y + h - p.y }))
        .reverse();
    case "left":
      // Rotated a quarter turn: hinge on the right side.
      return outline(h, w, def, cut).map((p) => ({ x: x + w - p.y, y: y + p.x }));
    case "right":
      // Mirrored across the diagonal: hinge on the left side.
      return outline(h, w, def, cut)
        .map((p) => ({ x: x + p.y, y: y + p.x }))
        .reverse();
  }
}

export function layoutFlat(model: BoxModel, dims: BoxDims) {
  const vars = { ...dims };
  const byId = new Map(model.panels.map((panel) => [panel.id, panel]));
  const roots = model.panels.filter((panel) => !panel.parent);
  if (roots.length !== 1) throw new Error(`${model.id}: one root panel expected`);

  const rects = new Map<string, Rect>();
  const place = (def: PanelDef): Rect => {
    const known = rects.get(def.id);
    if (known) return known;
    const w = evaluate(def.w, vars);
    const h = evaluate(def.h, vars);
    if (!(w > 0 && h > 0)) throw new Error(`${model.id}/${def.id}: size must be positive`);
    let rect: Rect = { x: 0, y: 0, w, h };
    if (def.parent) {
      const parentDef = byId.get(def.parent);
      if (!parentDef || !def.edge) throw new Error(`${model.id}/${def.id}: bad parent or edge`);
      const parent = place(parentDef);
      const offset = def.offset === undefined ? 0 : evaluate(def.offset, vars);
      rect = {
        top: { x: parent.x + offset, y: parent.y + parent.h, w, h },
        bottom: { x: parent.x + offset, y: parent.y - h, w, h },
        left: { x: parent.x - w, y: parent.y + offset, w, h },
        right: { x: parent.x + parent.w, y: parent.y + offset, w, h },
      }[def.edge];
    }
    rects.set(def.id, rect);
    return rect;
  };
  model.panels.forEach(place);

  // Move the blank so it starts at (0, 0).
  const all = [...rects.values()];
  const minX = Math.min(...all.map((r) => r.x));
  const minY = Math.min(...all.map((r) => r.y));
  const panels: FlatPanel[] = model.panels.map((def) => {
    const r = rects.get(def.id) as Rect;
    const rect = { x: r.x - minX, y: r.y - minY, w: r.w, h: r.h };
    const cut = def.taper === undefined ? 0 : evaluate(def.taper, vars);
    return { id: def.id, rect, polygon: polygon(rect, def, cut), def };
  });
  const width = Math.max(...panels.map((p) => p.rect.x + p.rect.w));
  const height = Math.max(...panels.map((p) => p.rect.y + p.rect.h));
  return { panels, flatSize: { w: width, h: height } };
}
