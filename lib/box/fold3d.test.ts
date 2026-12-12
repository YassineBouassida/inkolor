import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { foldedBounds } from "./fold3d";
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

describe("mailer lid", () => {
  it("opens above the box at fold 2", () => {
    const dims = { L: 200, W: 150, H: 60, t: 3 };
    const closed = foldedBounds(boxModels["mailer-0427"], dims, 1);
    const open = foldedBounds(boxModels["mailer-0427"], dims, 2);
    expect(open.max.y).toBeGreaterThan(closed.max.y + 100);
  });
});
