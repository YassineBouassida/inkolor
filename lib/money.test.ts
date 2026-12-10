import { describe, expect, it } from "vitest";
import { formatDinars } from "./money";

describe("formatDinars", () => {
  it("shows millimes as dinars with three decimals, the Tunisian way", () => {
    expect(formatDinars(12500)).toBe("12,500 DT");
    expect(formatDinars(5)).toBe("0,005 DT");
    expect(formatDinars(1234567).replace(/\s/g, " ")).toBe("1 234,567 DT");
  });
});
