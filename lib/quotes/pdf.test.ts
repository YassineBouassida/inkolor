import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { pdfSafe, quotePdf, type QuotePdfData } from "./pdf";

const data: QuotePdfData = {
  reference: "IO-2026-0007",
  date: new Date("2026-12-11T10:00:00Z"),
  validityDays: 30,
  customer: { name: "Salma Ben Ali", company: "Huilerie", phone: "22 500 930", email: null },
  subject: "Cartes de visite",
  lines: [{ designation: "Cartes 85 × 55 mm, recto-verso", quantity: 500, unitPriceMillimes: 90 }],
  vatBasisPoints: 1900,
  shop: { phones: ["22 500 930"], city: "Sfax", email: null },
  texts: {
    delays: "5 jours ouvrés",
    payment: "50 % à la commande",
    conditions: "BAT validé avant impression.",
    footer: "MF : [à fournir]",
  },
};

describe("quotePdf", () => {
  it("builds a one-page A4 quote", async () => {
    const pdf = await PDFDocument.load(await quotePdf(data));
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toBe("Devis IO-2026-0007");
    expect(pdf.getPage(0).getSize().width).toBeCloseTo(595.28);
  });

  it("goes onto more pages for long quotes, and survives Arabic text", async () => {
    const lines = Array.from({ length: 60 }, (_, index) => ({
      designation: `Ligne ${index + 1} : une désignation assez longue pour passer sur deux lignes du tableau`,
      quantity: 1,
      unitPriceMillimes: 1000,
    }));
    const bytes = await quotePdf({
      ...data,
      lines,
      customer: { ...data.customer, name: "سلمى بن علي" },
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });

  it("keeps French and replaces what the standard fonts can't draw", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    expect(pdfSafe("Étiquettes Ø 50 × 30 — œuvre", font)).toBe("Étiquettes Ø 50 × 30 — œuvre");
    expect(pdfSafe("سلمى", font)).toBe("????");
  });
});
