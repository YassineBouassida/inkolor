// Rules for customer files: which types are accepted, how they are named and served.

export const maxUploadBytes = 200 * 1024 * 1024;

// The extension decides the type: browsers send wrong or empty types for .ai and .eps.
const contentTypes: Record<string, string> = {
  pdf: "application/pdf",
  ai: "application/postscript",
  eps: "application/postscript",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  tif: "image/tiff",
  tiff: "image/tiff",
  webp: "image/webp",
  heic: "image/heic",
  svg: "image/svg+xml",
};

// Types a browser can show without running anything (never SVG: it can carry scripts).
const inlineSafe = new Set(["pdf", "jpg", "jpeg", "png", "webp"]);

export function fileExtension(name: string) {
  return /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? null;
}

export function contentTypeFor(name: string) {
  const extension = fileExtension(name);
  return (extension && contentTypes[extension]) || null;
}

export function canServeInline(name: string) {
  return inlineSafe.has(fileExtension(name) ?? "");
}

/** The customer's file name, kept for display and downloads: no folders, no control characters. */
export function cleanFileName(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!clean || clean === "." || clean === "..") return "fichier";
  if (clean.length <= 200) return clean;
  const extension = fileExtension(clean);
  return extension ? `${clean.slice(0, 190)}.${extension}` : clean.slice(0, 200);
}

/** Where the file lives in storage. Never derived from the customer's file name. */
export function storageKeyFor(id: string, name: string, now = new Date()) {
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `uploads/${now.getUTCFullYear()}/${month}/${id}.${fileExtension(name) ?? "bin"}`;
}

export function contentDisposition(name: string, inline: boolean) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
