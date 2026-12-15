import { describe, expect, it } from "vitest";
import { customerQuoteEmail, shopQuoteEmail, type QuoteEmailData } from "./emails";
import { nextReference, referencePrefix } from "./reference";

describe("references", () => {
  it("numbers requests per year, in Tunis time", () => {
    expect(referencePrefix(new Date("2026-06-01T12:00:00Z"))).toBe("IO-2026-");
    // 23:30 UTC on 31 December is already the new year in Tunis (UTC+1).
    expect(referencePrefix(new Date("2026-12-31T23:30:00Z"))).toBe("IO-2027-");
    expect(referencePrefix(new Date("2026-06-01T12:00:00Z"), "CMD")).toBe("CMD-2026-");
  });

  it("follows the year's last reference", () => {
    expect(nextReference("IO-2026-", null)).toBe("IO-2026-0001");
    expect(nextReference("IO-2026-", "IO-2026-0041")).toBe("IO-2026-0042");
    expect(nextReference("IO-2026-", "IO-2026-9999")).toBe("IO-2026-10000");
    expect(nextReference("IO-2027-", "IO-2026-0041")).toBe("IO-2027-0001");
  });
});

describe("quote emails", () => {
  const data: QuoteEmailData = {
    reference: "IO-2026-0007",
    source: "product",
    name: "Salma <Ben Ali>",
    phone: "+21622500930",
    email: "salma@example.com",
    company: null,
    message: "Livraison avant le 15",
    files: ["carte.pdf"],
  };
  const lines = [{ label: "Quantité", value: "500 ex." }];

  it("gives the customer the reference, the request and WhatsApp, escaped", () => {
    const email = customerQuoteEmail(
      { ...data, to: "salma@example.com", locale: "fr", subject: "Cartes de visite", lines },
      { phones: ["+21622500930"], whatsappUrl: "https://wa.me/21622500930?text=x" },
    );
    expect(email.subject).toBe("Votre demande de devis IO-2026-0007");
    expect(email.text).toContain("Référence : IO-2026-0007");
    expect(email.text).toContain("- Quantité : 500 ex.");
    expect(email.text).toContain("- carte.pdf");
    expect(email.text).toContain("22 500 930");
    expect(email.html).toContain("Salma &lt;Ben Ali&gt;");
    expect(email.html).not.toContain("<Ben Ali>");
  });

  it("writes to Arabic customers in Arabic, right to left", () => {
    const email = customerQuoteEmail(
      { ...data, to: "salma@example.com", locale: "ar", subject: "بطاقات الزيارة", lines },
      { phones: ["+21622500930"], whatsappUrl: "https://wa.me/21622500930" },
    );
    expect(email.subject).toBe("طلب عرض السعر IO-2026-0007");
    expect(email.html).toContain('dir="rtl"');
    expect(email.text).toContain("المرجع: IO-2026-0007");
  });

  it("tells the shop who asked and links to the request", () => {
    const email = shopQuoteEmail({
      ...data,
      to: ["atelier@example.com", "gerant@example.com"],
      subject: "Cartes de visite",
      lines,
      adminUrl: "https://inkolors.tn/admin/devis/12",
    });
    expect(email.to).toEqual(["atelier@example.com", "gerant@example.com"]);
    expect(email.subject).toBe("Nouvelle demande IO-2026-0007 : Cartes de visite");
    expect(email.text).toContain("Origine : Produit");
    expect(email.text).toContain("- Téléphone : 22 500 930");
    expect(email.text).toContain("Ouvrir la demande : https://inkolors.tn/admin/devis/12");
  });
});
