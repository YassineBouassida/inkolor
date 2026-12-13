import { Box3, Matrix4, Vector3 } from "three";
import { foldAngle } from "../three/fold.ts";
import { layoutFlat } from "./layout.ts";
import type { BoxDims, BoxModel, FlatPanel } from "./types.ts";

// The 3D box from the flat blank (docs/SUR-MESURE.md §3, docs/NOTES-3D.md). Pure maths with
// three.js matrices, no React, so it is tested.
//
// "Flat space": the blank lies in the x–y plane as in layoutFlat(); z points out of the board
// (the inside, which faces up while folding); the board occupies z ∈ [−t, 0], so the printed
// outside is the −z face. Each panel's frame has its origin at its own corner: its board is the
// box [0, w] × [0, h] × [−t, 0]. Millimetres; the viewer scales to metres.

export type FoldedPanel = FlatPanel & {
  /** Panel frame → flat space (before the whole box is turned upright). */
  matrix: Matrix4;
};

/** Axis and direction of each hinge so that a positive angle folds the panel up (+z). */
function hingeRotation(edge: NonNullable<FlatPanel["def"]["edge"]>, angle: number) {
  switch (edge) {
    case "top":
      return new Matrix4().makeRotationX(angle);
    case "bottom":
      return new Matrix4().makeRotationX(-angle);
    case "left":
      return new Matrix4().makeRotationY(angle);
    case "right":
      return new Matrix4().makeRotationY(-angle);
  }
}

/**
 * Every panel's matrix for a fold value (0 flat, 1 closed, 2 open: docs/SUR-MESURE.md §3).
 * child = parent · move to the hinge · turn around it · move the child's hinge to the origin.
 */
export function foldPanels(model: BoxModel, dims: BoxDims, fold: number): FoldedPanel[] {
  const { panels } = layoutFlat(model, dims);
  const byId = new Map(panels.map((panel) => [panel.id, panel]));
  const matrices = new Map<string, Matrix4>();

  const matrixOf = (panel: FlatPanel): Matrix4 => {
    const known = matrices.get(panel.id);
    if (known) return known;
    const { def, rect } = panel;
    if (!def.parent || !def.edge) {
      matrices.set(panel.id, new Matrix4());
      return matrices.get(panel.id)!;
    }
    const parent = byId.get(def.parent)!;
    const p = parent.rect;
    // The hinge's start, in the parent's frame and in the child's own frame.
    const [inParent, inChild] = {
      top: [new Vector3(rect.x - p.x, p.h, 0), new Vector3(0, 0, 0)],
      bottom: [new Vector3(rect.x - p.x, 0, 0), new Vector3(0, rect.h, 0)],
      left: [new Vector3(0, rect.y - p.y, 0), new Vector3(rect.w, 0, 0)],
      right: [new Vector3(p.w, rect.y - p.y, 0), new Vector3(0, 0, 0)],
    }[def.edge];
    const angle = foldAngle(fold, def.foldClosed, def.foldOpen);
    const matrix = matrixOf(parent)
      .clone()
      .multiply(new Matrix4().makeTranslation(inParent))
      .multiply(hingeRotation(def.edge, angle))
      .multiply(new Matrix4().makeTranslation(inChild.clone().negate()));
    matrices.set(panel.id, matrix);
    return matrix;
  };

  return panels.map((panel) => ({ ...panel, matrix: matrixOf(panel) }));
}

/**
 * How the whole blank is turned in the scene: flat on the floor at fold 0; upright once closed.
 * Boxes built around their bottom (mailer) stay as they are; a tube of walls (RSC, étui) lies
 * on a wall, so it is stood up, front wall towards the viewer. Degrees, applied x then y.
 */
export const uprightRotation: Record<string, { closed: [number, number]; flat: [number, number] }> =
  {
    "mailer-0427": { flat: [-90, 0], closed: [-90, 0] },
    "rsc-0201": { flat: [-90, 0], closed: [0, 180] },
    "etui-tuck": { flat: [-90, 0], closed: [0, 0] },
  };

export function assemblyMatrix(modelId: string, fold: number) {
  const { flat, closed } = uprightRotation[modelId] ?? { flat: [-90, 0], closed: [-90, 0] };
  const k = Math.min(1, Math.max(0, fold));
  const degrees = (a: number, b: number) => ((a + (b - a) * k) * Math.PI) / 180;
  return new Matrix4()
    .makeRotationY(degrees(flat[1], closed[1]))
    .multiply(new Matrix4().makeRotationX(degrees(flat[0], closed[0])));
}

/** Bounding box of the folded board in the scene (mm), for centring and camera distances. */
export function foldedBounds(model: BoxModel, dims: BoxDims, fold: number) {
  const assembly = assemblyMatrix(model.id, fold);
  const box = new Box3();
  for (const panel of foldPanels(model, dims, fold)) {
    const { w, h } = panel.rect;
    for (const [x, y, z] of [
      [0, 0, 0],
      [w, 0, 0],
      [0, h, 0],
      [w, h, 0],
      [0, 0, -dims.t],
      [w, 0, -dims.t],
      [0, h, -dims.t],
      [w, h, -dims.t],
    ]) {
      box.expandByPoint(new Vector3(x, y, z).applyMatrix4(panel.matrix).applyMatrix4(assembly));
    }
  }
  return box;
}
