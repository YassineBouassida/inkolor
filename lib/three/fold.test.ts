import { describe, expect, it } from "vitest";
import { degrees, foldAngle, mm } from "./fold";

describe("fold maths", () => {
  it("works in metres", () => {
    expect(mm(200)).toBe(0.2);
    expect(degrees(90)).toBeCloseTo(Math.PI / 2);
  });

  it("goes from flat to closed, then opens a lid", () => {
    expect(foldAngle(0, 90)).toBe(0);
    expect(foldAngle(0.5, 90)).toBeCloseTo(degrees(45));
    expect(foldAngle(1, 90)).toBeCloseTo(degrees(90));
    // A lid: closed at 90°, open at -20° (past upright, backwards).
    expect(foldAngle(1.5, 90, -20)).toBeCloseTo(degrees(35));
    expect(foldAngle(2, 90, -20)).toBeCloseTo(degrees(-20));
    // No open state: stays closed; out-of-range values are clamped.
    expect(foldAngle(2, 90)).toBeCloseTo(degrees(90));
    expect(foldAngle(-1, 90)).toBe(0);
  });
});
