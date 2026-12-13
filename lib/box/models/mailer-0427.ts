import { tucked, type BoxModel } from "../types.ts";

// FEFCO 0427, boîte d'expédition à rabat (e-commerce mailer). The bottom in the middle; front and
// back walls below and above it, each folding over into a double wall; the side walls left and
// right, also doubled; ears on the ends of the front and back walls that lock inside the side
// walls; the lid hinged on the back wall, with its tuck flap and two dust flaps.
//
// Allowances: + t on the outer walls and the bottom, + 2t on the lid (it closes over the walls).
// Indicative: the shop validates the production dieline (docs/SUR-MESURE.md §3).
// Flat size: w = (L + t) + 2 · max(H + (H + t), W / 2 − t)   (side walls, or the ears if wider),
//            h = H + (H + t) + (W + t) + (H + t) + (W + 2t) + H = 4H + 2W + 5t.

const ear = (id: string, parent: string, edge: "left" | "right") => ({
  id,
  parent,
  edge,
  w: "W / 2 - t",
  h: "H",
  offset: "t",
  shape: "taper" as const,
  taper: "min(10, H / 4)",
  // Inside the side wall.
  foldClosed: tucked,
});

export const mailer0427: BoxModel = {
  id: "mailer-0427",
  panels: [
    { id: "bottom", w: "L + t", h: "W + t", foldClosed: 0, face: "bottom" },
    {
      id: "front",
      parent: "bottom",
      edge: "bottom",
      w: "L + t",
      h: "H + t",
      foldClosed: 90,
      face: "front",
    },
    { id: "front-in", parent: "front", edge: "bottom", w: "L + t", h: "H", foldClosed: 180 },
    ear("front-ear-left", "front", "left"),
    ear("front-ear-right", "front", "right"),
    {
      id: "back",
      parent: "bottom",
      edge: "top",
      w: "L + t",
      h: "H + t",
      foldClosed: 90,
      face: "back",
    },
    ear("back-ear-left", "back", "left"),
    ear("back-ear-right", "back", "right"),
    {
      id: "lid",
      parent: "back",
      edge: "top",
      w: "L + t",
      h: "W + 2 * t",
      foldClosed: 90,
      foldOpen: -20,
      face: "top",
      faceInside: "inside-top",
    },
    {
      id: "lid-tuck",
      parent: "lid",
      edge: "top",
      w: "L + t",
      h: "H",
      shape: "tuck",
      taper: "min(12, H / 3)",
      foldClosed: 90,
      // Inside the double front wall (2t) rather than over it.
      sink: "3 * t",
    },
    {
      id: "lid-dust-left",
      parent: "lid",
      edge: "left",
      w: "H - t",
      h: "W",
      offset: "t",
      shape: "taper",
      taper: "min(15, H / 3)",
      // Inside the side wall once closed.
      foldClosed: tucked,
    },
    {
      id: "lid-dust-right",
      parent: "lid",
      edge: "right",
      w: "H - t",
      h: "W",
      offset: "t",
      shape: "taper",
      taper: "min(15, H / 3)",
      foldClosed: tucked,
    },
    {
      id: "left",
      parent: "bottom",
      edge: "left",
      w: "H + t",
      h: "W + t",
      foldClosed: 90,
      face: "left",
    },
    { id: "left-in", parent: "left", edge: "left", w: "H", h: "W + t", foldClosed: 180 },
    {
      id: "right",
      parent: "bottom",
      edge: "right",
      w: "H + t",
      h: "W + t",
      foldClosed: 90,
      face: "right",
    },
    { id: "right-in", parent: "right", edge: "right", w: "H", h: "W + t", foldClosed: 180 },
  ],
};
