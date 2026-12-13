import { tucked, type BoxModel } from "../types.ts";

// Étui à rabats (reverse tuck end folding carton: bottles, flasks, cosmetics). Four walls in a
// row (back, right, front, left) with a glue flap; the top closes on the back wall, the bottom on
// the front wall (reverse tuck), each with a rounded tuck flap and two dust flaps on the sides.
//
// Allowances: + t on walls and closures (thin board, 0.5 mm). Indicative: the shop validates the
// production dieline (docs/SUR-MESURE.md §3).
// Flat size: w = 15 + 2(L + t) + 2(W + t),
//            h = 2 · tuck + 2 · (W + t) + H, with tuck = min(0.6 W, 25).

const tuck = "min(W * 0.6, 25)";

const dust = (id: string, parent: string, edge: "top" | "bottom") => ({
  id,
  parent,
  edge,
  w: "W + t",
  h: "min(W * 0.7, H * 0.4)",
  shape: "taper" as const,
  taper: "W * 0.25",
  // Under the top (or bottom) panel.
  foldClosed: tucked,
});

export const etuiTuck: BoxModel = {
  id: "etui-tuck",
  panels: [
    { id: "back", w: "L + t", h: "H", foldClosed: 0, face: "back" },
    {
      id: "right",
      parent: "back",
      edge: "right",
      w: "W + t",
      h: "H",
      foldClosed: 90,
      face: "right",
    },
    {
      id: "front",
      parent: "right",
      edge: "right",
      w: "L + t",
      h: "H",
      foldClosed: 90,
      face: "front",
    },
    {
      id: "left",
      parent: "front",
      edge: "right",
      w: "W + t",
      h: "H",
      foldClosed: 90,
      face: "left",
    },
    {
      id: "glue",
      parent: "back",
      edge: "left",
      w: 15,
      h: "H",
      shape: "taper",
      taper: 5,
      // Glued inside the left wall.
      foldClosed: tucked,
      glue: true,
    },
    { id: "top", parent: "back", edge: "top", w: "L + t", h: "W + t", foldClosed: 90, face: "top" },
    {
      id: "top-tuck",
      parent: "top",
      edge: "top",
      w: "L + t",
      h: tuck,
      shape: "tuck",
      taper: "min(W * 0.3, 8)",
      // Tucked inside the front wall.
      foldClosed: tucked,
    },
    dust("right-top", "right", "top"),
    dust("left-top", "left", "top"),
    {
      id: "bottom",
      parent: "front",
      edge: "bottom",
      w: "L + t",
      h: "W + t",
      foldClosed: 90,
      face: "bottom",
    },
    {
      id: "bottom-tuck",
      parent: "bottom",
      edge: "bottom",
      w: "L + t",
      h: tuck,
      shape: "tuck",
      taper: "min(W * 0.3, 8)",
      // Tucked inside the back wall.
      foldClosed: tucked,
    },
    dust("right-bottom", "right", "bottom"),
    dust("left-bottom", "left", "bottom"),
  ],
};
