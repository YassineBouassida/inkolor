// Money is an integer number of millimes (1 DT = 1000 millimes): CLAUDE.md, Hard rules.

/** 12500 → "12,500 DT" (fr-TN: three decimals, comma). */
export function formatDinars(millimes: number) {
  const dinars = new Intl.NumberFormat("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(millimes / 1000);
  return `${dinars} DT`;
}

/**
 * A price typed in dinars ("12,500", "12.5", "1 200", "-3") → millimes, or null when it isn't
 * one. At most three decimals: a millime is the smallest unit.
 */
export function parseDinars(text: string) {
  // \s also matches the non-breaking spaces Intl puts in "1 200".
  const clean = text.replace(/\s/g, "").replace(/DT$/i, "").replace(",", ".");
  const match = /^(-?)(\d+)(?:\.(\d{1,3}))?$/.exec(clean);
  if (!match) return null;
  const [, sign, whole, decimals = ""] = match;
  const millimes = Number(whole) * 1000 + Number(decimals.padEnd(3, "0"));
  return Number.isSafeInteger(millimes) ? (sign ? -millimes : millimes) : null;
}

/** Millimes → "12,500" for an input (no currency, no thousands separator). */
export function dinarsInput(millimes: number) {
  const sign = millimes < 0 ? "-" : "";
  const value = Math.abs(millimes);
  return `${sign}${Math.floor(value / 1000)},${String(value % 1000).padStart(3, "0")}`;
}

/** Totals of a quote's lines (unit prices HT): VAT in basis points (1900 = 19 %). */
export function quoteTotals(
  lines: { quantity: number; unitPriceMillimes: number }[],
  vatBasisPoints: number,
) {
  const ht = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceMillimes, 0);
  const vat = Math.round((ht * vatBasisPoints) / 10000);
  return { ht, vat, ttc: ht + vat };
}
