import { describe, expect, it, vi } from "vitest";

// customers.ts reads the database; only its pure helpers are tested here.
vi.mock("@/db", () => ({ db: {} }));
const { customersCsv, searchCustomers } = await import("./customers");

const salma = {
  phone: "+21622500930",
  name: "Salma Ben Ali",
  company: "Huilerie Sfax",
  emails: ["salma@example.com"],
  otherNames: ["S. Ben Ali"],
  requests: 3,
  lastRequestAt: new Date("2026-12-01T10:00:00Z"),
};
const karim = {
  phone: "+33612345678",
  name: '=HYPERLINK("x")',
  company: null,
  emails: [],
  otherNames: [],
  requests: 1,
  lastRequestAt: new Date("2026-11-20T10:00:00Z"),
};

describe("searchCustomers", () => {
  it("finds a customer by name, company, email or phone typed any way", () => {
    const all = [salma, karim];
    expect(searchCustomers(all, "huilerie")).toEqual([salma]);
    expect(searchCustomers(all, "s. ben")).toEqual([salma]);
    expect(searchCustomers(all, "22 500 930")).toEqual([salma]);
    expect(searchCustomers(all, "5009")).toEqual([salma]);
    expect(searchCustomers(all, "")).toEqual(all);
  });
});

describe("customersCsv", () => {
  it("writes a CSV Excel opens in French, without running formulas", () => {
    const csv = customersCsv([salma, karim]);
    expect(csv.startsWith("﻿Nom;Société;Téléphone")).toBe(true);
    const [, first, second] = csv.trim().split("\r\n");
    expect(first).toBe("Salma Ben Ali;Huilerie Sfax;22 500 930;salma@example.com;3;2026-12-01");
    expect(second.startsWith(`"'=HYPERLINK(""x"")";;'+33612345678;`)).toBe(true);
  });
});
