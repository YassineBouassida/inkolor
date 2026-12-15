import { describe, expect, it } from "vitest";
import { checkDetails, depositOf, detailsInput, orderTotals } from "./checkout";

const details = (input: Record<string, unknown>) =>
  checkDetails(detailsInput.parse({ fulfilment: "pickup", payment: "cash", ...input }));

describe("checkDetails", () => {
  it("asks for a city and an address only for a delivery", () => {
    expect(details({ city: "", address: "" })).toMatchObject({ ok: true });
    expect(details({ fulfilment: "delivery" })).toEqual({ ok: false, fields: ["city", "address"] });
    const delivery = details({
      fulfilment: "delivery",
      city: " Sfax ",
      address: "Route de Tunis km 4",
    });
    expect(delivery).toMatchObject({
      ok: true,
      details: { city: "Sfax", address: "Route de Tunis km 4" },
    });
    // A pickup forgets an address typed before switching back.
    expect(details({ city: "Sfax", address: "Route de Tunis km 4" })).toMatchObject({
      ok: true,
      details: { city: null, address: null },
    });
  });

  it("reads a matricule fiscal, optional", () => {
    expect(details({ taxId: " 1234567a/m/000 " })).toMatchObject({
      ok: true,
      details: { taxId: "1234567A/M/000" },
    });
    expect(details({ taxId: "" })).toMatchObject({ ok: true, details: { taxId: null } });
    expect(details({ taxId: "<b>" })).toEqual({ ok: false, fields: ["taxId"] });
    expect(details({ taxId: "12" })).toEqual({ ok: false, fields: ["taxId"] });
  });

  it("keeps a payment proof only for a transfer or D17", () => {
    const proof = crypto.randomUUID();
    expect(details({ payment: "transfer", proof })).toMatchObject({ details: { proof } });
    expect(details({ payment: "cash", proof })).toMatchObject({ details: { proof: null } });
    expect(() => detailsInput.parse({ fulfilment: "pickup", payment: "card" })).toThrow();
  });
});

describe("orderTotals", () => {
  it("adds cart lines with their own VAT, a quote's VAT on its sum", () => {
    // 3 lines of 10,001 DT HT: 1,900190 each → 1,900 rounded, three times.
    const lines = [{ totalHt: 10_001 }, { totalHt: 10_001 }, { totalHt: 10_001 }];
    expect(orderTotals(lines, 1900, "lines")).toEqual({ ht: 30_003, vat: 5_700, ttc: 35_703 });
    expect(orderTotals(lines, 1900, "sum")).toEqual({ ht: 30_003, vat: 5_701, ttc: 35_704 });
  });
});

describe("depositOf", () => {
  it("is a share of the total TTC, or nothing without the setting", () => {
    expect(depositOf(178_500, 5000)).toBe(89_250);
    expect(depositOf(100_001, 3000)).toBe(30_000);
    expect(depositOf(178_500, null)).toBeNull();
  });
});
