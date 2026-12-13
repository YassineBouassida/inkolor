import { tucked, type BoxModel, type PanelDef } from "../types.ts";

// FEFCO 0201, caisse américaine. Four walls in a row (front, left, back, right) with a glue flap,
// four flaps on top and four underneath, each half the width deep so the long ones meet in the
// middle. Flaps are narrower by t, which leaves the usual slot between them.
//
// Allowances: walls and flaps get + t (one board thickness) for the folds: indicative, the shop
// validates the production dieline (docs/SUR-MESURE.md §3).
// Flat size: w = 35 + 2(L + t) + 2(W + t), h = (H + t) + 2 · (W + t) / 2.

const wall = (
  id: string,
  w: string,
  parent: string | undefined,
  face: PanelDef["face"],
): PanelDef => ({
  id,
  w,
  h: "H + t",
  ...(parent ? { parent, edge: "right" as const } : {}),
  foldClosed: parent ? 90 : 0,
  face,
});

// The short flaps fold first, under the long ones: a little past 90° in the 3D (tucked), or they
// would lie in the same plane and show through the print (docs/NOTES-3D.md).
const flaps = (wallId: string, length: string, under = false): PanelDef[] =>
  (["top", "bottom"] as const).map((edge) => ({
    id: `${wallId}-${edge}`,
    parent: wallId,
    edge,
    w: `${length} - t`,
    h: "(W + t) / 2",
    offset: "t / 2",
    foldClosed: under ? tucked : 90,
  }));

export const rsc0201: BoxModel = {
  id: "rsc-0201",
  panels: [
    wall("front", "L + t", undefined, "front"),
    // The flat layout is seen from the inside: the wall after the front is the left one.
    wall("left", "W + t", "front", "left"),
    wall("back", "L + t", "left", "back"),
    wall("right", "W + t", "back", "right"),
    {
      id: "glue",
      parent: "front",
      edge: "left",
      w: 35,
      h: "H + t",
      shape: "taper",
      taper: 8,
      // Glued inside the right wall.
      foldClosed: tucked,
      glue: true,
    },
    // The top is two long flaps meeting in the middle: the front one carries the "top" print.
    ...flaps("front", "L + t").map((flap) =>
      flap.edge === "top" ? { ...flap, face: "top" as const } : flap,
    ),
    ...flaps("left", "W + t", true),
    ...flaps("back", "L + t"),
    ...flaps("right", "W + t", true),
  ],
};
