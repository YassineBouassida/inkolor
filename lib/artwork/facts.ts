// What the server reads from an uploaded artwork file (docs/PRODUCT-FORMS.md §5), stored in
// `uploads.checks`. Facts only: whether they suit the format is decided by checks.ts against the
// customer's choices, so the badges follow the form and the back office can recompute them.

/** A PDF box or a page, in mm, with the page rotation applied. */
export type BoxMm = { wMm: number; hMm: number };

export type ArtworkFacts = {
  /** The file's extension (pdf, ai, jpg…). */
  format: string;
  /** What the first bytes say, or null when they match no known type. */
  detected: DetectedKind | null;
  /** The content agrees with the extension. */
  contentMatches: boolean;
  /** False when the file couldn't be read (damaged, or a type not analysed). */
  readable: boolean;
  /** First page of a PDF (or PDF-compatible .ai) and the page count. */
  pdf?: { pages: number; media: BoxMm; trim: BoxMm | null; bleed: BoxMm | null };
  image?: { widthPx: number; heightPx: number; dpi: number | null; colour: Colour };
};

export type DetectedKind = "pdf" | "postscript" | "jpeg" | "png" | "tiff" | "webp" | "heic" | "svg";
export type Colour = "cmyk" | "rgb" | "grey" | "other";

// Kinds each extension may contain. An .ai file is PDF-compatible (recent Illustrator) or
// PostScript (old versions).
const allowedKinds: Record<string, DetectedKind[]> = {
  pdf: ["pdf"],
  ai: ["pdf", "postscript"],
  eps: ["postscript"],
  jpg: ["jpeg"],
  jpeg: ["jpeg"],
  png: ["png"],
  tif: ["tiff"],
  tiff: ["tiff"],
  webp: ["webp"],
  heic: ["heic"],
  svg: ["svg"],
};

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** The file type from its first bytes (the first 1 KB is enough). */
export function detectKind(head: Uint8Array): DetectedKind | null {
  if (startsWith(head, ascii("%PDF-"))) return "pdf";
  if (startsWith(head, ascii("%!PS")) || startsWith(head, [0xc5, 0xd0, 0xd3, 0xc6])) {
    return "postscript";
  }
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(head, [0x49, 0x49, 0x2a, 0x00]) || startsWith(head, [0x4d, 0x4d, 0x00, 0x2a])) {
    return "tiff";
  }
  if (startsWith(head, ascii("RIFF")) && startsWith(head, ascii("WEBP"), 8)) return "webp";
  if (startsWith(head, ascii("ftyp"), 4)) {
    const brand = String.fromCharCode(...head.slice(8, 12));
    if (["heic", "heix", "mif1", "msf1"].includes(brand)) return "heic";
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(head.slice(0, 1024));
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(text)) {
    return "svg";
  }
  return null;
}

export function contentMatches(format: string, detected: DetectedKind | null) {
  return detected !== null && (allowedKinds[format] ?? []).includes(detected);
}
