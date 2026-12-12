// The small amount of maths the 3D boxes need (docs/NOTES-3D.md). Pure, so it's tested.

/** Millimetres → scene units. One scene unit is one metre: three.js and its lights expect it. */
export function mm(value: number) {
  return value / 1000;
}

export function degrees(value: number) {
  return (value * Math.PI) / 180;
}

/**
 * A panel's rotation around its hinge, in radians, for the fold slider (docs/SUR-MESURE.md §3):
 * 0 = flat, 1 = closed (`closedDeg`), 1 → 2 opens it to `openDeg` (a lid). Without `openDeg`,
 * values above 1 stay closed.
 */
export function foldAngle(fold: number, closedDeg: number, openDeg?: number) {
  const value = Math.min(2, Math.max(0, fold));
  if (value <= 1) return degrees(closedDeg * value);
  if (openDeg === undefined) return degrees(closedDeg);
  return degrees(closedDeg + (openDeg - closedDeg) * (value - 1));
}
