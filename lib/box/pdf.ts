import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { pdfSafe } from "../quotes/pdf.ts";
import type { Dieline } from "./dieline.ts";
import type { SvgOptions } from "./svg.ts";

// toPDF(): the same dieline as a PDF at 1:1 (the page is the blank plus margins), for the back
// office and the shop's test print (docs/PLAN.md P2.2). pdf-lib, already used for quotes.

const point = 72 / 25.4; // PDF points per millimetre
const margin = 15;
const red = rgb(0.83, 0, 0);
const ink = rgb(0.12, 0.1, 0.13);
const muted = rgb(0.36, 0.33, 0.38);
const faceFill = rgb(0.96, 0.93, 0.96);

export async function toPDF(dieline: Dieline, options: SvgOptions) {
  const document = await PDFDocument.create();
  document.setTitle(options.title);
  document.setAuthor("INK'OLORS");
  const font = await document.embedFont(StandardFonts.Helvetica);
  const { w, h } = dieline.flatSize;
  const footer = 22;
  const page = document.addPage([(w + 2 * margin) * point, (h + 2 * margin + footer) * point]);
  // PDF is y-up like the flat layout; x is mirrored to show the printed side, as svg.ts does.
  const at = (x: number, y: number) => ({
    x: (margin + w - x) * point,
    y: (margin + footer + y) * point,
  });

  for (const rect of Object.values(dieline.faces)) {
    page.drawRectangle({
      ...at(rect.x + rect.w, rect.y),
      width: rect.w * point,
      height: rect.h * point,
      color: faceFill,
    });
  }
  for (const path of dieline.crease) {
    for (let i = 0; i < path.length - 1; i++) {
      page.drawLine({
        start: at(path[i].x, path[i].y),
        end: at(path[i + 1].x, path[i + 1].y),
        thickness: 0.6,
        color: ink,
        dashArray: [6, 4],
      });
    }
  }
  for (const path of dieline.cut) {
    for (let i = 0; i < path.length - 1; i++) {
      page.drawLine({
        start: at(path[i].x, path[i].y),
        end: at(path[i + 1].x, path[i + 1].y),
        thickness: 0.8,
        color: red,
      });
    }
  }

  const day = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeZone: "Africa/Tunis",
  }).format(options.date);
  const lines = [
    options.title,
    `Intérieur ${options.dims.L} × ${options.dims.W} × ${options.dims.H} mm · à plat ${Math.round(w)} × ${Math.round(h)} mm · ${day}`,
    "Vu côté impression. Échelle 1:1, imprimer sans ajustement à la page. Schéma indicatif : le tracé de production est validé par INK'OLORS.",
  ];
  lines.forEach((line, index) => {
    page.drawText(pdfSafe(line, font), {
      x: margin * point,
      y: (footer - 6 - index * 5) * point,
      size: index === 0 ? 10 : 8,
      font,
      color: index === 0 ? ink : muted,
    });
  });
  return document.save();
}
