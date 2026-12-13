import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { faceViews, foldedBounds, foldPanels } from "./fold3d";
import { boxModels } from "./models/index";
import type { BoxDims } from "./types";

// The folded box must have the outer size of a real box: no panel sticking out, no gap.
// Scene axes once upright: x = length, y = height, z = width (depth).

const size = (model: string, dims: BoxDims, fold: number) => {
  const bounds = foldedBounds(boxModels[model], dims, fold);
  return bounds.getSize(new Vector3());
};

describe.each([
  ["mailer-0427", { L: 200, W: 150, H: 60, t: 3 }],
  ["rsc-0201", { L: 300, W: 200, H: 200, t: 3 }],
  ["etui-tuck", { L: 60, W: 60, H: 200, t: 0.5 }],
] as const)("%s", (model, dims) => {
  it("lies flat, one board thick, at fold 0", () => {
    expect(size(model, dims, 0).y).toBeCloseTo(dims.t, 6);
  });

  it("closes into a box of its outer size, upright", () => {
    const closed = size(model, dims, 1);
    // Outer = inner + the walls' thickness (allowances in the model): within a few boards.
    const close = (actual: number, inner: number) => {
      expect(actual).toBeGreaterThanOrEqual(inner);
      expect(actual).toBeLessThanOrEqual(inner + 4 * dims.t + 0.01);
    };
    close(closed.x, dims.L);
    close(closed.y, dims.H);
    close(closed.z, dims.W);
  });
});

describe.each([
  ["mailer-0427", { L: 200, W: 150, H: 60, t: 3 }],
  ["rsc-0201", { L: 300, W: 200, H: 120, t: 3 }],
  ["etui-tuck", { L: 60, W: 40, H: 200, t: 0.5 }],
] as const)("faces of %s", (model, dims) => {
  const views = faceViews(boxModels[model], dims);
  // Where each face looks, and its size seen upright (± the walls' allowances).
  const expected: Record<string, { normal: [number, number, number]; w: number; h: number }> = {
    front: { normal: [0, 0, 1], w: dims.L, h: dims.H },
    back: { normal: [0, 0, -1], w: dims.L, h: dims.H },
    left: { normal: [-1, 0, 0], w: dims.W, h: dims.H },
    right: { normal: [1, 0, 0], w: dims.W, h: dims.H },
    top: { normal: [0, 1, 0], w: dims.L, h: dims.W },
    bottom: { normal: [0, -1, 0], w: dims.L, h: dims.W },
  };

  // RSC: the top print is on the front flap, half the width deep (the flaps meet in the middle).
  if (model === "rsc-0201") expected.top.h = dims.W / 2;

  it.each(Object.keys(expected))("%s faces outwards, upright", (face) => {
    const view = views.find((candidate) => candidate.face === face);
    if (!view) return; // Not every model prints every face.
    expect(view.normal.map((value) => value + 0)).toEqual(expected[face].normal);
    expect(view.w).toBeGreaterThanOrEqual(expected[face].w - 0.01);
    expect(view.w).toBeLessThanOrEqual(expected[face].w + 4 * dims.t + 0.01);
    expect(view.h).toBeGreaterThanOrEqual(expected[face].h - 0.01);
    expect(view.h).toBeLessThanOrEqual(expected[face].h + 4 * dims.t + 0.01);
  });

  // A panel lying in a printed face's board would show through the print (z-fighting), one in
  // front of it would hide it: glue, dust and short flaps and tucks must go inside.
  it("has nothing in the plane of a printed face", () => {
    const panels = foldPanels(boxModels[model], dims, 1);
    for (const view of views.filter((candidate) => candidate.side === "outside")) {
      const face = panels.find((panel) => panel.id === view.panelId)!;
      const toFace = face.matrix.clone().invert();
      for (const other of panels.filter((panel) => panel !== face)) {
        const { w, h } = other.rect;
        const corners = [0, -dims.t].flatMap((z) =>
          [
            [0, 0],
            [w, 0],
            [0, h],
            [w, h],
          ].map(([x, y]) => new Vector3(x, y, z).applyMatrix4(other.matrix).applyMatrix4(toFace)),
        );
        // In the face's frame the inside is +z: in its board or in front of it.
        const inBoard = corners.every((p) => p.z <= 1e-6);
        const overlap =
          Math.min(face.rect.w, Math.max(...corners.map((p) => p.x))) -
            Math.max(0, Math.min(...corners.map((p) => p.x))) >
            1 &&
          Math.min(face.rect.h, Math.max(...corners.map((p) => p.y))) -
            Math.max(0, Math.min(...corners.map((p) => p.y))) >
            1;
        expect(inBoard && overlap, `${other.id} on ${view.face}`).toBe(false);
      }
    }
  });

  it("prints the walls and the top", () => {
    const faces = views.map((view) => view.face);
    for (const face of ["front", "back", "left", "right", "top"]) expect(faces).toContain(face);
  });
});

describe("mailer lid", () => {
  it("shows its inside towards the viewer when open", () => {
    const view = faceViews(boxModels["mailer-0427"], { L: 200, W: 150, H: 60, t: 3 }).find(
      (candidate) => candidate.face === "inside-top",
    )!;
    expect(view.side).toBe("inside");
    expect(view.normal[2]).toBeGreaterThan(0.9);
  });

  it("opens above the box at fold 2", () => {
    const dims = { L: 200, W: 150, H: 60, t: 3 };
    const closed = foldedBounds(boxModels["mailer-0427"], dims, 1);
    const open = foldedBounds(boxModels["mailer-0427"], dims, 2);
    expect(open.max.y).toBeGreaterThan(closed.max.y + 100);
  });
});
