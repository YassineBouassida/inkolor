import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { formatDinars, quoteTotals } from "../money.ts";

// The quote PDF (docs/BACK-OFFICE.md): INK'OLORS header, reference, customer, lines, totals HT /
// TVA / TTC, validity, delays, payment, conditions and the legal footer from the settings.
// Standard PDF fonts only: they cover French but not Arabic script (PLAN.md, open questions), so
// characters they can't draw become "?".

export type QuotePdfData = {
  reference: string;
  date: Date;
  validityDays: number;
  customer: { name: string; company: string | null; phone: string; email: string | null };
  subject: string | null;
  lines: { designation: string; quantity: number; unitPriceMillimes: number }[];
  vatBasisPoints: number;
  shop: { phones: string[]; city: string; email: string | null };
  texts: { delays: string; payment: string; conditions: string; footer: string };
  logo?: Uint8Array;
};

const purple = rgb(0x6c / 255, 0x18 / 255, 0x78 / 255);
const ink = rgb(0.12, 0.1, 0.13);
const muted = rgb(0.36, 0.33, 0.38);
const line = rgb(0.88, 0.85, 0.87);
const margin = 50;
const pageSize: [number, number] = [595.28, 841.89]; // A4

/** Keeps what the standard fonts can draw (WinAnsi), so a name in Arabic doesn't break the PDF. */
export function pdfSafe(text: string, font: PDFFont) {
  const charset = new Set(font.getCharacterSet());
  return [...text.replace(/ | /g, " ")]
    .map((char) => (char === "\n" || charset.has(char.codePointAt(0) ?? 0) ? char : "?"))
    .join("");
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let current = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width || !current) current = next;
      else {
        lines.push(current);
        current = word;
      }
    }
    lines.push(current);
  }
  return lines;
}

const formatDay = (date: Date) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Tunis" }).format(date);

export async function quotePdf(data: QuotePdfData) {
  const document = await PDFDocument.create();
  document.setTitle(`Devis ${data.reference}`);
  document.setAuthor("INK'OLORS");
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const safe = (text: string) => pdfSafe(text, regular);
  const width = pageSize[0] - 2 * margin;

  let page: PDFPage = document.addPage(pageSize);
  let y = pageSize[1] - margin;
  const text = (
    value: string,
    x: number,
    options: {
      size?: number;
      font?: PDFFont;
      color?: typeof ink;
      align?: "end";
      width?: number;
    } = {},
  ) => {
    const { size = 10, font = regular, color = ink } = options;
    const clean = safe(value);
    const shift = options.align === "end" ? font.widthOfTextAtSize(clean, size) : 0;
    page.drawText(clean, { x: x - shift, y, size, font, color });
  };
  const newPageIfNeeded = (needed: number) => {
    if (y - needed > margin + 40) return;
    page = document.addPage(pageSize);
    y = pageSize[1] - margin;
  };
  const paragraph = (title: string, body: string) => {
    const lines = wrap(safe(body), regular, 9, width);
    newPageIfNeeded(14 + lines.length * 12);
    text(title, margin, { font: bold, size: 9.5 });
    y -= 13;
    for (const row of lines) {
      text(row, margin, { size: 9, color: muted });
      y -= 12;
    }
    y -= 6;
  };

  // Header: logo or name, the shop's contact, and "DEVIS".
  if (data.logo) {
    const logo = await document.embedJpg(data.logo);
    const scaled = logo.scaleToFit(170, 70);
    page.drawImage(logo, { x: margin, y: y - scaled.height + 10, ...scaled });
  } else {
    text("INK'OLORS", margin, { font: bold, size: 20, color: purple });
  }
  text("DEVIS", pageSize[0] - margin, { font: bold, size: 22, color: purple, align: "end" });
  y -= 20;
  text(data.reference, pageSize[0] - margin, { font: bold, size: 11, align: "end" });
  y -= 14;
  text(`Date : ${formatDay(data.date)}`, pageSize[0] - margin, {
    size: 9,
    color: muted,
    align: "end",
  });
  y -= 12;
  const validUntil = new Date(data.date.getTime() + data.validityDays * 24 * 60 * 60 * 1000);
  text(`Valable jusqu'au ${formatDay(validUntil)}`, pageSize[0] - margin, {
    size: 9,
    color: muted,
    align: "end",
  });
  y -= 12;
  const shopLine = [data.shop.phones.join(" · "), data.shop.city, data.shop.email]
    .filter(Boolean)
    .join(" · ");
  text(shopLine, margin, { size: 9, color: muted });
  y -= 30;

  // Customer.
  text("Client", margin, { font: bold, size: 10, color: purple });
  y -= 14;
  for (const row of [
    data.customer.name,
    data.customer.company,
    data.customer.phone,
    data.customer.email,
  ].filter((value): value is string => !!value)) {
    text(row, margin, { size: 10 });
    y -= 13;
  }
  if (data.subject) {
    y -= 4;
    text(`Objet : ${data.subject}`, margin, { size: 10, font: bold });
    y -= 13;
  }
  y -= 14;

  // Lines.
  const columns = {
    quantity: margin + width * 0.62,
    unit: margin + width * 0.8,
    total: margin + width,
  };
  const header = () => {
    page.drawRectangle({ x: margin, y: y - 6, width, height: 20, color: rgb(0.96, 0.93, 0.96) });
    text("Désignation", margin + 6, { font: bold, size: 9 });
    text("Qté", columns.quantity, { font: bold, size: 9, align: "end" });
    text("PU HT", columns.unit, { font: bold, size: 9, align: "end" });
    text("Total HT", columns.total - 6, { font: bold, size: 9, align: "end" });
    y -= 24;
  };
  header();
  for (const entry of data.lines) {
    const rows = wrap(safe(entry.designation), regular, 9.5, width * 0.55);
    const height = rows.length * 12 + 8;
    if (y - height < margin + 60) {
      page = document.addPage(pageSize);
      y = pageSize[1] - margin;
      header();
    }
    rows.forEach((row, index) => {
      text(row, margin + 6, { size: 9.5 });
      if (index === 0) {
        text(String(entry.quantity), columns.quantity, { size: 9.5, align: "end" });
        text(formatDinars(entry.unitPriceMillimes), columns.unit, { size: 9.5, align: "end" });
        text(formatDinars(entry.quantity * entry.unitPriceMillimes), columns.total - 6, {
          size: 9.5,
          align: "end",
        });
      }
      y -= 12;
    });
    y -= 4;
    page.drawLine({
      start: { x: margin, y: y + 6 },
      end: { x: margin + width, y: y + 6 },
      color: line,
      thickness: 0.5,
    });
    y -= 4;
  }

  // Totals.
  const totals = quoteTotals(data.lines, data.vatBasisPoints);
  newPageIfNeeded(70);
  y -= 6;
  const total = (label: string, value: number, strong = false) => {
    text(label, columns.unit, {
      size: strong ? 11 : 10,
      font: strong ? bold : regular,
      align: "end",
    });
    text(formatDinars(value), columns.total - 6, {
      size: strong ? 11 : 10,
      font: strong ? bold : regular,
      align: "end",
      color: strong ? purple : ink,
    });
    y -= strong ? 18 : 15;
  };
  total("Total HT", totals.ht);
  total(`TVA ${(data.vatBasisPoints / 100).toLocaleString("fr-FR")} %`, totals.vat);
  total("Total TTC", totals.ttc, true);
  y -= 16;

  paragraph("Délais", data.texts.delays);
  paragraph("Paiement", data.texts.payment);
  paragraph("Conditions", data.texts.conditions);

  // Footer on every page: legal details and the page number.
  const pages = document.getPages();
  pages.forEach((each, index) => {
    const footer = wrap(safe(data.texts.footer), regular, 7.5, width - 40);
    footer.forEach((row, rowIndex) => {
      each.drawText(row, {
        x: margin,
        y: 34 - rowIndex * 9,
        size: 7.5,
        font: regular,
        color: muted,
      });
    });
    const number = `${index + 1} / ${pages.length}`;
    each.drawText(number, {
      x: pageSize[0] - margin - regular.widthOfTextAtSize(number, 7.5),
      y: 34,
      size: 7.5,
      font: regular,
      color: muted,
    });
  });

  return document.save();
}
