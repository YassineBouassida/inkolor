import { describe, expect, it } from "vitest";
import { canUseBackOffice } from "./roles";

describe("canUseBackOffice", () => {
  it("lets active admin and staff in", () => {
    expect(canUseBackOffice({ role: "admin", active: true })).toBe(true);
    expect(canUseBackOffice({ role: "staff", active: true })).toBe(true);
  });

  it("keeps customers, deactivated accounts and missing roles out", () => {
    expect(canUseBackOffice({ role: "customer", active: true })).toBe(false);
    expect(canUseBackOffice({ role: "admin", active: false })).toBe(false);
    expect(canUseBackOffice({ role: null })).toBe(false);
  });
});
