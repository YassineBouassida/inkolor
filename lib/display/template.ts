import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { pdfSafe } from "../quotes/pdf.ts";
import type { Point } from "./geometry.ts";

// A print template for one face of the floor display (docs/SUR-MESURE.md §4, step 6): the face
// at 1:1 with its bleed and safe zone, for the customer's designer. Made in the browser on
// demand (pdf-lib loaded only then).

const point = 72 / 25.4; // PDF points per millimetre
const bleedMm = 3;
/** As in the on-screen face editor (components/box/box-artwork.tsx): docs/TO-CONFIRM.md. */
const safeMm = 3;
const margin = 15;
const footer = 22;

/** The outline moved outwards (positive) or inwards (negative) by `by` mm: its bounding box. */
function grown(outline: Point[], by: number) {
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  return {
    x: Math.min(...xs) - by,
    y: Math.min(...ys) - by,
    w: Math.max(...xs) - Math.min(...xs) + 2 * by,
    h: Math.max(...ys) - Math.min(...ys) + 2 * by,
  };
}

/**
 * A convex outline (counter-clockwise, y up: all the display's faces) moved inwards by `by` mm:
 * each corner along its bisector, far enough that both its edges move by `by`.
 */
export function inset(outline: Point[], by: number): Point[] {
  const inward = (a: Point, b: Point) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  };
  return outline.map((point, i) => {
    const before = outline[(i - 1 + outline.length) % outline.length];
    const after = outline[(i + 1) % outline.length];
    const n1 = inward(before, point);
    const n2 = inward(point, after);
    const bisector = { x: n1.x + n2.x, y: n1.y + n2.y };
    const length = Math.hypot(bisector.x, bisector.y) || 1;
    const unit = { x: bisector.x / length, y: bisector.y / length };
    const reach = by / Math.max(0.2, unit.x * n1.x + unit.y * n1.y);
    return { x: point.x + unit.x * reach, y: point.y + unit.y * reach };
  });
}

export async function faceTemplate(options: {
  outline: Point[];
  /** "Fronton", "Côté gauche"… */
  name: string;
  /** Model and size line, e.g. "Présentoir 160 × 45 × 35 cm". */
  subtitle: string;
}) {
  const { outline } = options;
  const size = grown(outline, 0);
  const document = await PDFDocument.create();
  document.setTitle(`Gabarit ${options.name}`);
  document.setAuthor("INK'OLORS");
  const font = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const page = document.addPage([
    (size.w + 2 * (bleedMm + margin)) * point,
    (size.h + 2 * (bleedMm + margin) + footer) * point,
  ]);
  // Face coordinates (mm, y up) → page points.
  const ox = margin + bleedMm - size.x;
  const oy = margin + bleedMm + footer - size.y;
  const at = (p: Point) => ({ x: (ox + p.x) * point, y: (oy + p.y) * point });
  const path = (points: Point[]) =>
    points
      .map((p, i) => {
        const { x, y } = at(p);
        // drawSvgPath is y-down from its origin: flip.
        return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${(-y).toFixed(2)}`;
      })
      .join(" ") + " Z";

  // Bleed: the whole bleed box in light magenta, the face's outline on top in white.
  const bleed = grown(outline, bleedMm);
  page.drawRectangle({
    ...at({ x: bleed.x, y: bleed.y }),
    width: bleed.w * point,
    height: bleed.h * point,
    color: rgb(0.98, 0.9, 0.95),
  });
  page.drawSvgPath(path(outline), {
    x: 0,
    y: 0,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.83, 0, 0),
    borderWidth: 0.8,
  });
  // The safe zone follows the face's shape (an arched header, a rounded side).
  page.drawSvgPath(path(inset(outline, safeMm)), {
    x: 0,
    y: 0,
    borderColor: rgb(0.42, 0.09, 0.47),
    borderWidth: 0.6,
    borderDashArray: [4, 3],
  });

  const lines = [
    { text: `Gabarit : ${options.name}`, font: bold, size: 10 },
    {
      text: `${options.subtitle} · face ${Math.round(size.w)} × ${Math.round(size.h)} mm à l'échelle 1:1`,
      font,
      size: 8,
    },
    {
      text: `Rouge : bord de la face (découpe) · rose : fond perdu ${bleedMm} mm à remplir · pointillés : zone de sécurité ${safeMm} mm pour les textes.`,
      font,
      size: 7,
    },
  ];
  lines.forEach((line, index) => {
    page.drawText(pdfSafe(line.text, line.font), {
      x: margin * point,
      y: (footer - 6 - index * 5) * point,
      size: line.size,
      font: line.font,
      color: rgb(0.12, 0.1, 0.13),
    });
  });
  return document.save();
}
