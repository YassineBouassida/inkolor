import { describe, expect, it } from "vitest";
import {
  dinarsInput,
  formatDinars,
  parseDinars,
  parsePercent,
  percentInput,
  quoteTotals,
} from "./money";

describe("formatDinars", () => {
  it("shows millimes as dinars with three decimals, the Tunisian way", () => {
    expect(formatDinars(12500)).toBe("12,500 DT");
    expect(formatDinars(5)).toBe("0,005 DT");
    expect(formatDinars(1234567).replace(/\s/g, " ")).toBe("1 234,567 DT");
  });
});

describe("parseDinars", () => {
  it("reads prices the way the shop types them", () => {
    expect(parseDinars("12,500")).toBe(12500);
    expect(parseDinars("12.5")).toBe(12500);
    expect(parseDinars("1 200")).toBe(1_200_000);
    expect(parseDinars("0,005 DT")).toBe(5);
    expect(parseDinars("-3")).toBe(-3000);
  });

  it("refuses anything finer than a millime or not a number", () => {
    for (const wrong of ["", "abc", "1,2345", "12,5,0", "1e3"]) {
      expect(parseDinars(wrong)).toBeNull();
    }
  });

  it("writes millimes back for an input", () => {
    expect(dinarsInput(12500)).toBe("12,500");
    expect(dinarsInput(-3000)).toBe("-3,000");
    expect(parseDinars(dinarsInput(987654))).toBe(987654);
  });
});

describe("quoteTotals", () => {
  it("adds the lines HT, then VAT rounded to the millime", () => {
    const lines = [
      { quantity: 500, unitPriceMillimes: 125 },
      { quantity: 1, unitPriceMillimes: 15000 },
      { quantity: 1, unitPriceMillimes: -2001 },
    ];
    expect(quoteTotals(lines, 1900)).toEqual({ ht: 75499, vat: 14345, ttc: 89844 });
    expect(quoteTotals([], 1900)).toEqual({ ht: 0, vat: 0, ttc: 0 });
  });
});

describe("parsePercent", () => {
  it("reads a percentage in hundredths, and writes it back", () => {
    expect(parsePercent("15")).toBe(1500);
    expect(parsePercent("12,5")).toBe(1250);
    expect(parsePercent("0.25 %")).toBe(25);
    expect(parsePercent("-5")).toBeNull();
    expect(parsePercent("1,234")).toBeNull();
    expect(parsePercent("abc")).toBeNull();
    expect(percentInput(1500)).toBe("15");
    expect(percentInput(1250)).toBe("12,5");
    expect(percentInput(25)).toBe("0,25");
  });
});
