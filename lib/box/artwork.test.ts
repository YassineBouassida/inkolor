import { describe, expect, it } from "vitest";
import { centred, defaultPlacement, filled, moved, placedRect } from "./artwork";

const face = { w: 200, h: 100 }; // mm, as seen on the box
const logo = { w: 400, h: 200 }; // px, 2:1

describe("artwork placement", () => {
  it("starts centred, 60 % wide, or smaller when that would be too tall", () => {
    expect(defaultPlacement(face, logo)).toEqual({ x: 50, y: 50, scale: 60, rotation: 0 });
    // A tall picture on a wide face: limited to 80 % of the face's height.
    const tall = defaultPlacement(face, { w: 100, h: 400 });
    expect(placedRect(face, { w: 100, h: 400 }, tall).h).toBeCloseTo(80, 0);
  });

  it("gives the drawn rectangle, swapped for a quarter turn", () => {
    expect(placedRect(face, logo, { x: 50, y: 50, scale: 50, rotation: 0 })).toEqual({
      cx: 100,
      cy: 50,
      w: 100,
      h: 50,
      rotation: 0,
    });
    // Turned 90°: it shows 50 mm wide (1:2), so it is drawn 100 × 50 then turned.
    const quarter = placedRect(face, logo, { x: 25, y: 50, scale: 25, rotation: 90 });
    expect(quarter).toMatchObject({ cx: 50, cy: 50, w: 100, h: 50, rotation: 90 });
  });

  it("centres and fills the face", () => {
    const start = { x: 10, y: 90, scale: 20, rotation: 0 as const };
    expect(centred(start)).toMatchObject({ x: 50, y: 50, scale: 20 });
    // 2:1 picture on a 2:1 face: exactly the face's width.
    expect(filled(face, logo, start)).toMatchObject({ x: 50, y: 50, scale: 100 });
    // Square picture on a 2:1 face: as wide as the face, overflowing top and bottom.
    expect(filled(face, { w: 100, h: 100 }, start).scale).toBe(100);
    // Tall picture: wide enough that its height covers the face.
    expect(filled(face, { w: 100, h: 400 }, start).scale).toBe(100);
    expect(filled(face, { w: 400, h: 100 }, start).scale).toBe(200);
  });

  it("keeps the centre on the face when moving", () => {
    expect(moved({ x: 98, y: 3, scale: 50, rotation: 0 }, 5, -5)).toMatchObject({ x: 100, y: 0 });
  });
});
