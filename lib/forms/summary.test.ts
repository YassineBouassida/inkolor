import { describe, expect, it } from "vitest";
import { readSeed } from "@/db/seed-data";
import { catalogSchema, productSchema, type Product } from "./definition";
import { defaultValues } from "./engine";
import { configurationSummary, type SummaryWords } from "./summary";

const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
  "products.json",
);
const catalog = catalogSchema.parse(seed);
const bySlug = (slug: string): Product =>
  productSchema.parse(seed.products.find((p) => (p as { slug: string }).slug === slug));
const words: SummaryWords = {
  yes: "Oui",
  no: "Non",
  files: (count) => `${count} fichier(s)`,
  units: { mm: "mm", cm: "cm", pieces: "ex." },
};

describe("configurationSummary", () => {
  it("describes a business card in plain French", () => {
    const cards = bySlug("cartes-de-visite");
    const values = { ...defaultValues(cards, catalog), finishes: ["coins-arrondis", "dorure"] };
    const lines = configurationSummary(cards, catalog, values, "fr", words);
    expect(lines.map((line) => `${line.label} : ${line.value}`)).toEqual([
      "Format : Standard 85 × 55 mm",
      "Orientation : Paysage",
      "Papier : Couché mat 350 g",
      "Impression : Recto-verso",
      "Pelliculage : Pelliculage mat",
      "Finitions : Coins arrondis, Dorure à chaud",
      "Quantité : 500 ex.",
      "Votre fichier : J'ai mon fichier prêt à imprimer",
      "Délai : Standard",
    ]);
  });

  it("uses Arabic labels, custom sizes and dimensions in their unit, and skips hidden fields", () => {
    const stickers = bySlug("stickers-etiquettes");
    const values = {
      ...defaultValues(stickers, catalog),
      shape: "carre",
      dimensions: { w: 50, h: 50 },
      diameter: 99,
    };
    const lines = configurationSummary(stickers, catalog, values, "ar", {
      ...words,
      units: { mm: "مم", cm: "سم", pieces: "نسخة" },
    });
    expect(lines.find((line) => line.key === "shape")).toEqual({
      key: "shape",
      label: "الشكل",
      value: "مربع",
    });
    expect(lines.find((line) => line.key === "dimensions")?.value).toBe("50 × 50 مم");
    expect(lines.some((line) => line.key === "diameter")).toBe(false);
  });

  it("shows toggles and attached files", () => {
    const packaging = bySlug("packaging-sur-mesure");
    const values = {
      ...defaultValues(packaging, catalog),
      sample: true,
      references: [crypto.randomUUID(), crypto.randomUUID()],
    };
    const byKey = new Map(
      configurationSummary(packaging, catalog, values, "fr", words).map((line) => [
        line.key,
        line.value,
      ]),
    );
    expect(byKey.get("sample")).toBe("Oui");
    expect(byKey.get("references")).toBe("2 fichier(s)");
  });
});
