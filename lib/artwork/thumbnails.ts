import type { PreviewArtwork } from "@/components/product-form/format-preview";

// Browser only: the first pages of the customer's file as images for the format preview
// (docs/PRODUCT-FORMS.md §4) and the box faces (P2.4). PDFs and PDF-compatible .ai files go
// through pdf.js, loaded only when one is chosen; JPG, PNG, WebP and SVG are shown as they are.
// Others (TIFF, EPS…) get none.

type Page = PreviewArtwork["pages"][number];

const shownImages = new Set(["jpg", "jpeg", "png", "webp", "svg"]);

async function pdfPages(file: File, maxPages: number, thumbnailWidth: number): Promise<Page[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await task.promise;
  try {
    const pages: Page[] = [];
    for (let number = 1; number <= Math.min(maxPages, document.numPages); number++) {
      const page = await document.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: thumbnailWidth / size.width });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) break;
      pages.push({ url: URL.createObjectURL(blob), width: size.width, height: size.height });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

function imagePage(file: File): Promise<Page[]> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const image = new Image();
    const fail = () => {
      URL.revokeObjectURL(url);
      resolve([]);
    };
    image.onload = () => {
      // An SVG without a size of its own has none to give: nothing to place.
      if (!image.naturalWidth || !image.naturalHeight) fail();
      else resolve([{ url, width: image.naturalWidth, height: image.naturalHeight }]);
    };
    image.onerror = fail;
    image.src = url;
  });
}

/**
 * Up to `maxPages` page images, or none when the file can't be shown. Never throws. PDF pages
 * are rendered `width` pixels wide (larger for a box face's texture).
 */
export async function thumbnails(
  file: File,
  extension: string,
  maxPages = 2,
  width = 600,
): Promise<Page[]> {
  try {
    if (extension === "pdf" || extension === "ai") return await pdfPages(file, maxPages, width);
    if (shownImages.has(extension)) return await imagePage(file);
  } catch {
    // Damaged, encrypted or not PDF-compatible: the badges say so, the preview stays empty.
  }
  return [];
}

export function releaseThumbnails(pages: Page[] | undefined) {
  for (const page of pages ?? []) URL.revokeObjectURL(page.url);
}
