import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone, telHref, whatsappHref } from "./shop";

describe("phone helpers", () => {
  it("shows Tunisian numbers the local way", () => {
    expect(formatPhone("+21622500930")).toBe("22 500 930");
    expect(formatPhone("+33612345678")).toBe("+33612345678");
  });

  it("builds tel: and WhatsApp links from E.164", () => {
    expect(telHref("+21622500930")).toBe("tel:+21622500930");
    expect(whatsappHref("+21622500930")).toBe("https://wa.me/21622500930");
    expect(whatsappHref("+21622500930", "Devis IO-2026-0001 : étuis")).toBe(
      "https://wa.me/21622500930?text=Devis%20IO-2026-0001%20%3A%20%C3%A9tuis",
    );
  });

  it("reads the numbers customers type", () => {
    for (const typed of [
      "22 500 930",
      "22.500.930",
      "+216 22 500 930",
      "00216 22500930",
      "21622500930",
    ]) {
      expect(normalizePhone(typed)).toBe("+21622500930");
    }
    expect(normalizePhone("+33 6 12 34 56 78")).toBe("+33612345678");
    for (const wrong of ["", "2250093", "+216 22 500 93", "abc", "+216225009301"]) {
      expect(normalizePhone(wrong)).toBeNull();
    }
  });
});
