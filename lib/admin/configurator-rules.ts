import { parseDinars } from "@/lib/money";

// What the back office's Configurateur accepts (docs/PLAN.md P2.8), pure so it is tested: the
// configurators normalise against these numbers, so they must make sense together.

export type Limits = { L: [number, number]; W: [number, number]; H: [number, number] };
export type Quantities = { step: number; default: number; recommended: number };
export type RangeRow = { min: number; max: number; default: number };

const whole = (value: number) => Number.isInteger(value);

/** "12,500" → 12500 millimes; "" → null ("Sur devis"); anything else, or negative → undefined. */
export function priceInput(text: string): number | null | undefined {
  if (text.trim() === "") return null;
  const millimes = parseDinars(text);
  return millimes === null || millimes < 0 ? undefined : millimes;
}

/** Each wrong dimension's key: whole millimetres, 10 to 3000, the minimum below the maximum. */
export function limitsErrors(limits: Limits) {
  return (["L", "W", "H"] as const).filter((key) => {
    const [min, max] = limits[key];
    return !whole(min) || !whole(max) || min < 10 || max > 3000 || min >= max;
  });
}

/** A standard size must fit its model's limits: the dimensions that don't. */
export function sizeErrors(size: { L: number; W: number; H: number }, limits: Limits) {
  return (["L", "W", "H"] as const).filter((key) => {
    const [min, max] = limits[key];
    return !whole(size[key]) || size[key] < min || size[key] > max;
  });
}

/** Packs and the quantities shown: whole, at least one pack, the default a whole number of packs. */
export function quantitiesErrors(qty: Quantities) {
  const errors: (keyof Quantities)[] = [];
  if (!whole(qty.step) || qty.step < 1 || qty.step > 10_000) errors.push("step");
  if (!whole(qty.default) || qty.default < qty.step || qty.default % qty.step !== 0) {
    errors.push("default");
  }
  if (!whole(qty.recommended) || qty.recommended < qty.step) errors.push("recommended");
  return errors;
}

/** The display's ranges: whole, positive, minimum ≤ default ≤ maximum. */
export function rangesErrors(ranges: Record<string, RangeRow>) {
  return Object.entries(ranges)
    .filter(
      ([, r]) =>
        ![r.min, r.max, r.default].every(whole) ||
        r.min < 1 ||
        r.min > r.default ||
        r.default > r.max,
    )
    .map(([key]) => key);
}
