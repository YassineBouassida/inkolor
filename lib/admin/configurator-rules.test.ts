import { describe, expect, it } from "vitest";
import {
  limitsErrors,
  priceInput,
  quantitiesErrors,
  rangesErrors,
  sizeErrors,
  type Limits,
} from "./configurator-rules";

const limits: Limits = { L: [80, 600], W: [60, 450], H: [20, 250] };

describe("configurator rules", () => {
  it("reads prices in dinars, empty as on quote, refuses the rest", () => {
    expect(priceInput("1,250")).toBe(1250);
    expect(priceInput(" 12 ")).toBe(12000);
    expect(priceInput("")).toBeNull();
    expect(priceInput("-1")).toBeUndefined();
    expect(priceInput("abc")).toBeUndefined();
  });

  it("checks the limits and that standard sizes fit them", () => {
    expect(limitsErrors({ L: [80, 600], W: [60, 450], H: [20, 250] })).toEqual([]);
    expect(limitsErrors({ L: [600, 80], W: [5, 450], H: [20, 250.5] })).toEqual(["L", "W", "H"]);
    expect(sizeErrors({ L: 150, W: 100, H: 50 }, limits)).toEqual([]);
    expect(sizeErrors({ L: 700, W: 100, H: 10 }, limits)).toEqual(["L", "H"]);
  });

  it("keeps quantities in whole packs", () => {
    expect(quantitiesErrors({ step: 50, default: 100, recommended: 500 })).toEqual([]);
    expect(quantitiesErrors({ step: 0, default: 120, recommended: 10 })).toEqual([
      "step",
      "default",
    ]);
    expect(quantitiesErrors({ step: 50, default: 120, recommended: 20 })).toEqual([
      "default",
      "recommended",
    ]);
  });

  it("keeps each range in order", () => {
    expect(rangesErrors({ height: { min: 120, max: 200, default: 160 } })).toEqual([]);
    expect(
      rangesErrors({
        height: { min: 120, max: 200, default: 210 },
        width: { min: 0, max: 80, default: 45 },
        depth: { min: 25, max: 50, default: 35 },
      }),
    ).toEqual(["height", "width"]);
  });
});
