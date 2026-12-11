import { PDFDocument, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import { contentMatches, detectKind, type ArtworkFacts, type BoxMm, type Colour } from "./facts";

// Reads the facts of an uploaded artwork file on the server (docs/PRODUCT-FORMS.md §5): type from
// the first bytes, PDF page boxes and count (pdf-lib), image pixels, density and colours (sharp).
// Never throws: a file it can't read is "unchecked", and the shop looks at it.

const pointsToMm = 25.4 / 72;

function boxMm(page: PDFPage, box: { width: number; height: number }): BoxMm {
  const w = box.width * pointsToMm;
  const h = box.height * pointsToMm;
  return page.getRotation().angle % 180 === 0 ? { wMm: w, hMm: h } : { wMm: h, hMm: w };
}

const sameBox = (a: { width: number; height: number }, b: { width: number; height: number }) =>
  Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;

async function readPdf(bytes: Uint8Array): Promise<ArtworkFacts["pdf"]> {
  const document = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const page = document.getPage(0);
  const media = page.getMediaBox();
  // pdf-lib answers with the crop (or media) box when a box isn't set.
  const trim = page.getTrimBox();
  const bleed = page.getBleedBox();
  return {
    pages: document.getPageCount(),
    media: boxMm(page, media),
    trim: sameBox(trim, media) ? null : boxMm(page, trim),
    bleed: sameBox(bleed, media) ? null : boxMm(page, bleed),
  };
}

const colours: Record<string, Colour> = {
  cmyk: "cmyk",
  srgb: "rgb",
  rgb: "rgb",
  rgb16: "rgb",
  scrgb: "rgb",
  "b-w": "grey",
  grey16: "grey",
};

async function readImage(bytes: Uint8Array): Promise<ArtworkFacts["image"]> {
  const metadata = await sharp(bytes).metadata();
  if (!metadata.width || !metadata.height) throw new Error("No image size");
  // EXIF orientations 5–8 turn the picture a quarter.
  const turned = (metadata.orientation ?? 1) >= 5;
  return {
    widthPx: turned ? metadata.height : metadata.width,
    heightPx: turned ? metadata.width : metadata.height,
    dpi: metadata.density ? Math.round(metadata.density) : null,
    colour: colours[metadata.space ?? ""] ?? "other",
  };
}

export async function analyseArtwork(format: string, bytes: Uint8Array): Promise<ArtworkFacts> {
  const detected = detectKind(bytes.subarray(0, 1024));
  const facts: ArtworkFacts = {
    format,
    detected,
    contentMatches: contentMatches(format, detected),
    readable: false,
  };
  if (!facts.contentMatches) return facts;
  try {
    if (detected === "pdf") return { ...facts, readable: true, pdf: await readPdf(bytes) };
    if (detected === "jpeg" || detected === "png" || detected === "tiff" || detected === "webp") {
      return { ...facts, readable: true, image: await readImage(bytes) };
    }
  } catch (error) {
    console.warn(
      `Artwork not readable (${format}):`,
      error instanceof Error ? error.message : error,
    );
  }
  return facts;
}
