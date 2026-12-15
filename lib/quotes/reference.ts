// References: quote requests "IO-2026-0001", orders "CMD-2026-0001", numbered per year
// (Tunis time) from 1.

/** "IO-2026-" (or "CMD-2026-") for a date, in the shop's time zone. */
export function referencePrefix(date = new Date(), code: "IO" | "CMD" = "IO") {
  const year = new Intl.DateTimeFormat("en", { timeZone: "Africa/Tunis", year: "numeric" }).format(
    date,
  );
  return `${code}-${year}-`;
}

/** The reference after the year's last one (null: none yet this year). */
export function nextReference(prefix: string, last: string | null) {
  const number = last?.startsWith(prefix) ? Number(last.slice(prefix.length)) : 0;
  return `${prefix}${String((Number.isFinite(number) ? number : 0) + 1).padStart(4, "0")}`;
}
