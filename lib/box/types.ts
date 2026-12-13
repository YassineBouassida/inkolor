// Box models as a tree of panels (docs/SUR-MESURE.md §3): one definition gives the flat dieline
// and, later, the 3D box. All sizes in millimetres.

export type Expr = string | number;

export type Edge = "top" | "bottom" | "left" | "right";

export type Face = "top" | "front" | "back" | "left" | "right" | "bottom" | "inside-top";

export type PanelShape =
  /** Plain rectangle. */
  | "rect"
  /** Tapered at its free end (dust flaps, glue flap): corners cut by `taper` mm. */
  | "taper"
  /** Rounded at its free end (tuck flap): corner radius `taper` mm. */
  | "tuck";

export type PanelDef = {
  id: string;
  /** Size in the flat layout: w across (x), h up (y). */
  w: Expr;
  h: Expr;
  shape?: PanelShape;
  /** Corner cut or radius for "taper" / "tuck" shapes. */
  taper?: Expr;
  /** Root panel when absent. */
  parent?: string;
  /** The parent's edge this panel hangs on (its hinge, a crease). */
  edge?: Edge;
  /** Shift along that edge from its start (left end for top/bottom, bottom end for left/right). */
  offset?: Expr;
  /** Degrees around the hinge when the box is closed, and open (a lid). For the 3D (P2.3). */
  foldClosed: number;
  foldOpen?: number;
  /**
   * 3D only: how far the panel slides inwards once closed. A tuck that goes down inside a double
   * wall: real board rolls over the wall's top, rigid 3D boards can't, so it would hang outside.
   */
  sink?: Expr;
  /** The printable face it shows once folded. */
  face?: Face;
  /** The face on its reverse side, printed on the back of the board (inside of a lid). */
  faceInside?: Face;
  glue?: boolean;
};

/**
 * Fold angle (3D only) of a panel that goes under another once closed: glue flaps, dust flaps,
 * tucks, the short flaps of a caisse. Past 90° by a little, so it tucks inside instead of lying
 * in the covering panel's plane (where it would show through the print).
 */
export const tucked = 93;

export type BoxModel = {
  id: string;
  panels: PanelDef[];
};

/** Inner dimensions of the box (what fits inside) and the board thickness. */
export type BoxDims = { L: number; W: number; H: number; t: number };

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

export type FlatPanel = {
  id: string;
  rect: Rect;
  /** Outline, counter-clockwise, in the flat layout (y up). */
  polygon: Point[];
  def: PanelDef;
};
