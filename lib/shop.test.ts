import { describe, expect, it } from "vitest";
import { formatPhone, telHref, whatsappHref } from "./shop";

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
});
