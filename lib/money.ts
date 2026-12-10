// Money is an integer number of millimes (1 DT = 1000 millimes): CLAUDE.md, Hard rules.

/** 12500 → "12,500 DT" (fr-TN: three decimals, comma). */
export function formatDinars(millimes: number) {
  const dinars = new Intl.NumberFormat("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(millimes / 1000);
  return `${dinars} DT`;
}
