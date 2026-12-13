import { Box3, Matrix4, Vector3 } from "three";
import { foldAngle } from "../three/fold.ts";
import { evaluate } from "./expr.ts";
import { layoutFlat } from "./layout.ts";
import type { BoxDims, BoxModel, Face, FlatPanel } from "./types.ts";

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
  // 1 closed, 0 flat or fully open.
  const closedness = Math.max(0, 1 - Math.abs(fold - 1));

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
    // Sinking (along the panel's own +z, inwards) as it closes, back out as it opens.
    const sink = def.sink === undefined ? 0 : evaluate(def.sink, dims) * closedness;
    const matrix = matrixOf(parent)
      .clone()
      .multiply(new Matrix4().makeTranslation(inParent))
      .multiply(hingeRotation(def.edge, angle))
      .multiply(new Matrix4().makeTranslation(inChild.clone().negate()))
      .multiply(new Matrix4().makeTranslation(0, 0, sink));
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

export type FaceView = {
  face: Face;
  panelId: string;
  /** "outside": the −z side of the board (material 5); "inside": the +z side (material 4). */
  side: "outside" | "inside";
  /**
   * Quarter turns (clockwise on the texture canvas) that make the face upright on the folded box:
   * walls read with their top up, the top and bottom with the front of the box at their foot.
   */
  turns: 0 | 1 | 2 | 3;
  /** Size of the face as seen upright (mm). */
  w: number;
  h: number;
  /** The way the printed side faces in the scene, closed (a lid's inside: open). */
  normal: [number, number, number];
};

/**
 * How each printable face is seen on the box (docs/PLAN.md P2.4), for drawing the customer's
 * picture the right way up. Measured closed (a lid's inside: open).
 *
 * On BoxGeometry the texture's up is the panel's +y on both sides; its right is −x seen from the
 * outside (−z) and +x from the inside. Turning the canvas by k quarter turns makes the picture's
 * up one of [up, right, down, left] of the texture: the one closest to the wanted direction.
 */
export function faceViews(model: BoxModel, dims: BoxDims): FaceView[] {
  const views: FaceView[] = [];
  const at = (fold: number) => {
    const assembly = assemblyMatrix(model.id, fold);
    return new Map(
      foldPanels(model, dims, fold).map((panel) => [
        panel.id,
        { panel, matrix: assembly.clone().multiply(panel.matrix) },
      ]),
    );
  };
  const closed = at(1);
  const open = model.panels.some((def) => def.foldOpen !== undefined) ? at(2) : closed;

  for (const def of model.panels) {
    for (const [face, side] of [
      [def.face, "outside"],
      [def.faceInside, "inside"],
    ] as const) {
      if (!face) continue;
      const { panel, matrix } = (face === "inside-top" ? open : closed).get(def.id)!;
      const direction = (x: number, y: number, z: number) =>
        new Vector3(x, y, z).transformDirection(matrix);
      const up = direction(0, 1, 0);
      const right = direction(side === "outside" ? -1 : 1, 0, 0);
      // Walls: up is up. Top: its foot at the front (+z), so up is −z. Bottom, the box tipped
      // over backwards to read it: up is +z.
      const wanted =
        face === "top" ? new Vector3(0, 0, -1) : face === "bottom" ? new Vector3(0, 0, 1) : null;
      const target = wanted ?? new Vector3(0, 1, 0);
      const candidates = [up, right, up.clone().negate(), right.clone().negate()];
      const scores = candidates.map((candidate) => candidate.dot(target));
      const turns = scores.indexOf(Math.max(...scores)) as FaceView["turns"];
      const { w, h } = panel.rect;
      const normal = direction(0, 0, side === "outside" ? -1 : 1);
      views.push({
        face,
        panelId: def.id,
        side,
        turns,
        ...(turns % 2 ? { w: h, h: w } : { w, h }),
        normal: [normal.x, normal.y, normal.z].map((value) => Math.round(value * 1000) / 1000) as [
          number,
          number,
          number,
        ],
      });
    }
  }
  return views;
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
