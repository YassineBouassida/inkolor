// Where the customer's picture sits on a face of the box (docs/SUR-MESURE.md §3, step 6). Pure:
// the 2D face preview, the 3D texture and, later, the production file use the same numbers.

/** Quarter turns of the picture, clockwise: 0°, 90°, 180°, 270°. */
export type QuarterTurn = 0 | 90 | 180 | 270;

export type Placement = {
  /** Centre of the picture, in % of the face (0 = left / top, 100 = right / bottom). */
  x: number;
  y: number;
  /** Width of the picture (as turned) in % of the face's width. */
  scale: number;
  rotation: QuarterTurn;
};

export const minScale = 5;
export const maxScale = 300;

/** A first placement: centred, 60 % of the face's width, or less if that's too tall. */
export function defaultPlacement(
  face: { w: number; h: number },
  image: { w: number; h: number },
): Placement {
  const fitHeight = ((face.h * 0.8 * (image.w / image.h)) / face.w) * 100;
  return { x: 50, y: 50, scale: clampScale(Math.min(60, fitHeight)), rotation: 0 };
}

export function clampScale(scale: number) {
  return Math.min(maxScale, Math.max(minScale, Math.round(scale * 10) / 10));
}

/** The picture's size once turned: a quarter turn swaps width and height. */
function turned(image: { w: number; h: number }, rotation: QuarterTurn) {
  return rotation === 90 || rotation === 270 ? { w: image.h, h: image.w } : image;
}

/**
 * The picture's rectangle on the face, in the face's units (mm or px), before turning: centre,
 * drawn width and height, and the turn to apply around the centre.
 */
export function placedRect(
  face: { w: number; h: number },
  image: { w: number; h: number },
  placement: Placement,
) {
  const shown = turned(image, placement.rotation);
  const shownW = (face.w * placement.scale) / 100;
  const shownH = shownW * (shown.h / shown.w);
  // Drawn before turning: for a quarter turn the drawn width is the shown height.
  const quarter = placement.rotation === 90 || placement.rotation === 270;
  return {
    cx: (face.w * placement.x) / 100,
    cy: (face.h * placement.y) / 100,
    w: quarter ? shownH : shownW,
    h: quarter ? shownW : shownH,
    rotation: placement.rotation,
  };
}

/** "Centrer". */
export function centred(placement: Placement): Placement {
  return { ...placement, x: 50, y: 50 };
}

/** "Remplir la face": centred and just large enough to cover the whole face. */
export function filled(
  face: { w: number; h: number },
  image: { w: number; h: number },
  placement: Placement,
): Placement {
  const shown = turned(image, placement.rotation);
  const coverWidth = Math.max(face.w, face.h * (shown.w / shown.h));
  return { ...placement, x: 50, y: 50, scale: clampScale((coverWidth / face.w) * 100) };
}

/** Moving with the keyboard or a drag: the centre stays on the face. */
export function moved(placement: Placement, dx: number, dy: number): Placement {
  const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value * 10) / 10));
  return { ...placement, x: clamp(placement.x + dx), y: clamp(placement.y + dy) };
}
