import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readSeed } from "@/db/seed-data";
import { catalogSchema, productSchema, type Product } from "@/lib/forms/definition";
import { defaultValues } from "@/lib/forms/engine";
import { previewModel } from "@/lib/forms/preview";
import { analyseArtwork } from "./analyse";
import { expectedPages, fileChecks, pagesCheck } from "./checks";
import { contentMatches, detectKind, type ArtworkFacts } from "./facts";

const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
  "products.json",
);
const catalog = catalogSchema.parse(seed);
const bySlug = (slug: string): Product =>
  productSchema.parse(seed.products.find((p) => (p as { slug: string }).slug === slug));

const mm = (value: number) => (value * 72) / 25.4;

async function pdf(pages: { w: number; h: number; trim?: [number, number] }[]) {
  const document = await PDFDocument.create();
  for (const { w, h, trim } of pages) {
    const page = document.addPage([mm(w), mm(h)]);
    if (trim) {
      page.setTrimBox(mm((w - trim[0]) / 2), mm((h - trim[1]) / 2), mm(trim[0]), mm(trim[1]));
    }
  }
  return document.save();
}

function image(width: number, height: number, colour: "rgb" | "cmyk" = "rgb") {
  const base = sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 30, b: 120 } },
  });
  return (colour === "cmyk" ? base.toColourspace("cmyk") : base).jpeg().toBuffer();
}

describe("detectKind", () => {
  it("knows files by their first bytes, not their name", () => {
    expect(detectKind(new TextEncoder().encode("%PDF-1.7\n"))).toBe("pdf");
    expect(detectKind(new TextEncoder().encode("%!PS-Adobe-3.0 EPSF-3.0"))).toBe("postscript");
    expect(detectKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(detectKind(new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="x">'))).toBe(
      "svg",
    );
    expect(detectKind(new TextEncoder().encode("hello"))).toBeNull();
  });

  it("accepts PDF-compatible .ai files and refuses a renamed file", () => {
    expect(contentMatches("ai", "pdf")).toBe(true);
    expect(contentMatches("pdf", "jpeg")).toBe(false);
    expect(contentMatches("png", null)).toBe(false);
  });
});

describe("analyseArtwork and fileChecks", () => {
  const cards = bySlug("cartes-de-visite");
  // 85 × 55 mm landscape with 2 mm bleed: the file should be 89 × 59 mm.
  const model = previewModel(cards, defaultValues(cards, catalog));

  it("passes a PDF at the format plus bleed", async () => {
    const facts = await analyseArtwork(
      "pdf",
      await pdf([
        { w: 89, h: 59 },
        { w: 89, h: 59 },
      ]),
    );
    expect(facts.pdf?.pages).toBe(2);
    expect(fileChecks(facts, model, cards)).toEqual([
      { code: "type", level: "ok", params: { format: "PDF" } },
      { code: "size", level: "ok", params: { w: 89, h: 59 } },
    ]);
  });

  it("warns about a PDF without bleed, turned, or at another size", async () => {
    const codes = async (w: number, h: number) =>
      fileChecks(await analyseArtwork("pdf", await pdf([{ w, h }])), model, cards).map(
        (check) => check.code,
      );
    expect(await codes(85, 55)).toContain("noBleed");
    expect(await codes(59, 89)).toContain("rotated");
    expect(await codes(210, 297)).toContain("sizeMismatch");
  });

  it("reads a trim box drawn inside crop marks", async () => {
    const facts = await analyseArtwork("pdf", await pdf([{ w: 105, h: 75, trim: [85, 55] }]));
    expect(fileChecks(facts, model, cards)[1]).toMatchObject({ code: "size", level: "ok" });
  });

  it("accepts a banner drawn at 1:10", async () => {
    const banner = bySlug("baches-banderoles");
    const values = { ...defaultValues(banner, catalog) };
    const bannerModel = previewModel(banner, values);
    if (!bannerModel) throw new Error("no model");
    const w = (bannerModel.widthMm + 2 * bannerModel.bleedMm) / 10;
    const h = (bannerModel.heightMm + 2 * bannerModel.bleedMm) / 10;
    const facts = await analyseArtwork("pdf", await pdf([{ w, h }]));
    expect(fileChecks(facts, bannerModel, banner)[1]).toMatchObject({
      code: "sizeScaled",
      params: { scale: "1:10" },
    });
  });

  it("measures an image's resolution at print size and its colours", async () => {
    // 89 mm at 300 dpi is 1051 px.
    const sharpImage = await analyseArtwork("jpg", await image(1060, 703, "cmyk"));
    expect(fileChecks(sharpImage, model, cards)).toEqual([
      { code: "type", level: "ok", params: { format: "JPG" } },
      { code: "dpi", level: "ok", params: { dpi: 302, min: 300 } },
      { code: "cmyk", level: "ok" },
    ]);
    const small = await analyseArtwork("jpg", await image(700, 465));
    expect(fileChecks(small, model, cards).map((check) => [check.code, check.level])).toEqual([
      ["type", "ok"],
      ["lowDpi", "warn"],
      ["rgb", "warn"],
    ]);
    const tiny = await analyseArtwork("jpg", await image(100, 66));
    expect(fileChecks(tiny, model, cards)).toContainEqual(
      expect.objectContaining({ code: "veryLowDpi", level: "error" }),
    );
  });

  it("flags a renamed file and leaves unreadable ones to the shop", async () => {
    const renamed = await analyseArtwork("pdf", await image(100, 100));
    expect(fileChecks(renamed, model, cards)).toEqual([
      { code: "typeMismatch", level: "error", params: { format: "PDF" } },
    ]);
    const broken = await analyseArtwork("pdf", new TextEncoder().encode("%PDF-1.7 broken"));
    expect(broken.readable).toBe(false);
    expect(fileChecks(broken, model, cards).at(-1)).toEqual({ code: "unchecked", level: "info" });
    const eps = await analyseArtwork("eps", new TextEncoder().encode("%!PS-Adobe-3.0 EPSF-3.0"));
    expect(fileChecks(eps, model, cards).at(-1)?.code).toBe("unchecked");
  });
});

describe("pages", () => {
  const facts = (pages: number): ArtworkFacts => ({
    format: "pdf",
    detected: "pdf",
    contentMatches: true,
    readable: true,
    pdf: { pages, media: { wMm: 89, hMm: 59 }, trim: null, bleed: null },
  });

  it("expects the pages the choices need", () => {
    const cards = bySlug("cartes-de-visite");
    const menus = bySlug("menus-restaurant");
    const brochures = bySlug("brochures-catalogues");
    expect(expectedPages(cards, catalog, { sides: "recto-verso" })).toBe(2);
    expect(expectedPages(cards, catalog, { sides: "recto" })).toBe(1);
    expect(expectedPages(menus, catalog, { type: "plie" })).toBe(4);
    expect(expectedPages(menus, catalog, { type: "livret" })).toBeNull();
    expect(expectedPages(brochures, catalog, { pages: 16 })).toBe(16);
    expect(expectedPages(bySlug("affiches"), catalog, {})).toBe(1);
  });

  it("counts the pages of all the files together", () => {
    const cards = bySlug("cartes-de-visite");
    expect(pagesCheck([facts(1), facts(1)], 2, cards)).toMatchObject({ code: "pages" });
    expect(pagesCheck([facts(3)], 2, cards)).toMatchObject({
      code: "pagesMismatch",
      params: { count: 3, expected: 2 },
    });
    expect(pagesCheck([facts(8), facts(8)], 16, bySlug("brochures-catalogues"))).toMatchObject({
      code: "singlePdf",
    });
    expect(pagesCheck([], 2, cards)).toBeNull();
  });
});
