import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { boxModels, dieline, evaluate, layoutFlat, toPDF, toSVG } from "./index";
import type { BoxDims, FlatPanel, Point } from "./types";

describe("evaluate", () => {
  it("computes size formulas without eval", () => {
    const vars = { L: 200, W: 150, H: 60, t: 3 };
    expect(evaluate("L + t", vars)).toBe(203);
    expect(evaluate("(W + t) / 2", vars)).toBe(76.5);
    expect(evaluate("min(10, H / 4)", vars)).toBe(10);
    expect(evaluate("max(L, W) * -1", vars)).toBe(-200);
    expect(evaluate(35, vars)).toBe(35);
  });

  it("refuses unknown names and bad syntax", () => {
    expect(() => evaluate("L + x", { L: 1 })).toThrow(/Unknown name "x"/);
    expect(() => evaluate("L +", { L: 1 })).toThrow();
    expect(() => evaluate("alert(1)", {})).toThrow();
    expect(() => evaluate("L / 0", { L: 1 })).toThrow(/finite/);
  });
});

// Hand-computed flat sizes (formulas in each model's header), three sizes per model.
const expected: Record<string, { dims: BoxDims; w: number; h: number }[]> = {
  "rsc-0201": [
    // w = 35 + 2(L + t) + 2(W + t), h = (H + t) + (W + t)
    { dims: { L: 300, W: 200, H: 200, t: 3 }, w: 35 + 606 + 406, h: 203 + 203 },
    { dims: { L: 400, W: 300, H: 300, t: 3 }, w: 35 + 806 + 606, h: 303 + 303 },
    { dims: { L: 600, W: 400, H: 400, t: 6 }, w: 35 + 1212 + 812, h: 406 + 406 },
  ],
  "mailer-0427": [
    // w = (L + t) + 2 · max(2H + t, W/2 − t), h = 4H + 2W + 5t
    { dims: { L: 150, W: 100, H: 50, t: 3 }, w: 153 + 2 * 103, h: 200 + 200 + 15 },
    { dims: { L: 200, W: 150, H: 60, t: 3 }, w: 203 + 2 * 123, h: 240 + 300 + 15 },
    // Wide and shallow: the ears (W/2 − t = 147) stick out further than the side walls (2H + t = 41).
    { dims: { L: 300, W: 300, H: 20, t: 1.5 }, w: 301.5 + 2 * 148.5, h: 80 + 600 + 7.5 },
  ],
  "etui-tuck": [
    // w = 15 + 2(L + t) + 2(W + t), h = 2 · min(0.6 W, 25) + 2(W + t) + H
    { dims: { L: 50, W: 50, H: 120, t: 0.5 }, w: 15 + 101 + 101, h: 50 + 101 + 120 },
    { dims: { L: 60, W: 60, H: 200, t: 0.5 }, w: 15 + 121 + 121, h: 50 + 121 + 200 },
    { dims: { L: 30, W: 30, H: 100, t: 0.6 }, w: 15 + 61.2 + 61.2, h: 36 + 61.2 + 100 },
  ],
};

const overlapArea = (a: FlatPanel, b: FlatPanel) => {
  const w = Math.min(a.rect.x + a.rect.w, b.rect.x + b.rect.w) - Math.max(a.rect.x, b.rect.x);
  const h = Math.min(a.rect.y + a.rect.h, b.rect.y + b.rect.h) - Math.max(a.rect.y, b.rect.y);
  return w > 1e-6 && h > 1e-6 ? w * h : 0;
};

/** A point on segment a–b. */
const onSegment = (p: Point, a: Point, b: Point) => {
  const cross = (p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x);
  const within =
    Math.min(a.x, b.x) - 1e-6 <= p.x &&
    p.x <= Math.max(a.x, b.x) + 1e-6 &&
    Math.min(a.y, b.y) - 1e-6 <= p.y &&
    p.y <= Math.max(a.y, b.y) + 1e-6;
  return Math.abs(cross) < 1e-3 && within;
};

describe.each(Object.entries(expected))("%s", (id, sizes) => {
  const model = boxModels[id];

  it.each(sizes)(
    "lays out flat at the hand-computed size ($dims.L × $dims.W × $dims.H)",
    ({ dims, w, h }) => {
      const { flatSize } = layoutFlat(model, dims);
      expect(flatSize.w).toBeCloseTo(w, 6);
      expect(flatSize.h).toBeCloseTo(h, 6);
    },
  );

  it.each(sizes)(
    "has no overlapping panels, creases only on hinges, one cut outline",
    ({ dims }) => {
      const result = dieline(model, dims);
      const { panels } = result;
      for (const a of panels) {
        for (const b of panels) if (a !== b) expect(overlapArea(a, b), `${a.id} / ${b.id}`).toBe(0);
      }
      // Every crease lies on the hinge of a child panel: the edge it shares with its parent.
      const hinges = panels
        .filter((panel) => panel.def.parent)
        .map((panel) => {
          const { x, y, w, h } = panel.rect;
          return {
            top: [
              { x, y },
              { x: x + w, y },
            ],
            bottom: [
              { x, y: y + h },
              { x: x + w, y: y + h },
            ],
            left: [
              { x: x + w, y },
              { x: x + w, y: y + h },
            ],
            right: [
              { x, y },
              { x, y: y + h },
            ],
          }[panel.def.edge!] as [Point, Point];
        });
      for (const [a, b] of result.crease) {
        expect(
          hinges.some(([p, q]) => onSegment(a, p, q) && onSegment(b, p, q)),
          `crease ${a.x},${a.y} → ${b.x},${b.y}`,
        ).toBe(true);
      }
      // Every hinge is fully creased.
      const creased = result.crease.reduce(
        (sum, [a, b]) => sum + Math.hypot(b.x - a.x, b.y - a.y),
        0,
      );
      const hingeLength = hinges.reduce((sum, [a, b]) => sum + Math.hypot(b.x - a.x, b.y - a.y), 0);
      expect(creased).toBeCloseTo(hingeLength, 3);
      // The cut is one closed outline around the blank.
      expect(result.cut).toHaveLength(1);
      const outline = result.cut[0];
      expect(outline[0].x).toBeCloseTo(outline[outline.length - 1].x, 3);
      expect(outline[0].y).toBeCloseTo(outline[outline.length - 1].y, 3);
    },
  );

  it("draws the same dieline every time (SVG snapshot)", () => {
    const { dims } = sizes[0];
    const svg = toSVG(dieline(model, dims), {
      title: id,
      dims,
      date: new Date("2026-12-12T10:00:00Z"),
    });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="[\d.]+mm"/);
    expect(svg).toMatchSnapshot();
  });
});

describe("toPDF", () => {
  it("makes a page the size of the blank plus margins, at 1:1", async () => {
    const dims = { L: 300, W: 200, H: 200, t: 3 };
    const result = dieline(boxModels["rsc-0201"], dims);
    const pdf = await PDFDocument.load(
      await toPDF(result, { title: "Caisse américaine", dims, date: new Date("2026-12-12") }),
    );
    const { width, height } = pdf.getPage(0).getSize();
    const mm = (points: number) => (points * 25.4) / 72;
    expect(mm(width)).toBeCloseTo(result.flatSize.w + 30, 3);
    expect(mm(height)).toBeCloseTo(result.flatSize.h + 30 + 22, 3);
  });
});
