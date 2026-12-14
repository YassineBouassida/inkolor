import * as z from "zod";
import type { Localized } from "@/db/schema";

// The floor display configurator's state (docs/SUR-MESURE.md §4) and its catalogue entry
// (seed/configurator.json `floorDisplay`). Sizes in centimetres, as the customer types them;
// the geometry (geometry.ts) works in millimetres. Pure, like lib/box-config.

export type HeaderShape = "arrondi" | "droit";
export type SideTop = "droit" | "arrondi" | "descendant-avant";
export type Base = "aucun" | "renforce" | "avec-plinthe";
export type DisplayColor = "brun" | "blanc" | "quadri";
export type DisplayFace = "fronton" | "cote-gauche" | "cote-droit" | "bandeau-bas" | "rebords";

export const displayFaces: DisplayFace[] = [
  "fronton",
  "cote-gauche",
  "cote-droit",
  "bandeau-bas",
  "rebords",
];

export type Range = { min: number; max: number; default: number };

export type DisplayCatalog = {
  id: string;
  /** Kept with a quote request, like the box models'. */
  version: number;
  name: Localized;
  ranges: Record<
    "height" | "width" | "depth" | "headerHeight" | "bottomBand" | "shelves" | "lip",
    Range
  >;
  headerShapes: HeaderShape[];
  sideTops: SideTop[];
  bases: Base[];
  colors: DisplayColor[];
  /** Advice by load per shelf, lightest first: the board to use, or "sur-devis". */
  loadAdvice: { maxKgPerShelf: number; board: string }[];
};

export type DisplayConfig = {
  /** Total height, width and depth, cm. */
  height: number;
  width: number;
  depth: number;
  header: { shape: HeaderShape; height: number };
  sideTop: SideTop;
  /** Bottom band (bandeau bas), cm. */
  band: number;
  shelves: {
    count: number;
    /** Between shelves, cm; null = spread evenly. */
    spacing: number | null;
    /** Front lip, cm. */
    lip: number;
    tilted: boolean;
  };
  base: Base;
  /** Expected load per shelf, kg; null = not given. */
  load: number | null;
  color: DisplayColor;
  qty: number;
};

export const maxQuantity = 10_000;
/** The lowest space between two shelves, and above the top one, cm. */
export const minShelfGap = 15;

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const number = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
};
const inRange = (value: unknown, range: Range) => clamp(value, range.min, range.max, range.default);
const oneOf = <T extends string>(value: unknown, options: T[]) =>
  options.includes(value as T) ? (value as T) : options[0];

export function defaultDisplay(catalog: DisplayCatalog): DisplayConfig {
  const { ranges } = catalog;
  return {
    height: ranges.height.default,
    width: ranges.width.default,
    depth: ranges.depth.default,
    header: { shape: catalog.headerShapes[0], height: ranges.headerHeight.default },
    sideTop: catalog.sideTops[0],
    band: ranges.bottomBand.default,
    shelves: {
      count: ranges.shelves.default,
      spacing: null,
      lip: ranges.lip.default,
      tilted: false,
    },
    base: catalog.bases[0],
    load: null,
    color: catalog.colors[0],
    qty: 1,
  };
}

/** The highest even spacing the shelves can take (cm): the top one keeps room above it. */
export function maxSpacing(config: Pick<DisplayConfig, "height" | "header" | "band" | "shelves">) {
  const body = config.height - config.header.height;
  const free = body - config.band - minShelfGap;
  return Math.max(minShelfGap, Math.floor(free / Math.max(1, config.shelves.count - 1)));
}

/** Any configuration made consistent with the catalogue's ranges and choices. */
export function normalizeDisplay(
  input: Partial<DisplayConfig>,
  catalog: DisplayCatalog,
): DisplayConfig {
  const base = defaultDisplay(catalog);
  const { ranges } = catalog;
  const height = inRange(input.height, ranges.height);
  // The header and the band leave room for at least two shelf gaps.
  const header = {
    shape: oneOf(input.header?.shape, catalog.headerShapes),
    height: clamp(
      input.header?.height,
      ranges.headerHeight.min,
      Math.min(ranges.headerHeight.max, Math.floor(height / 3)),
      base.header.height,
    ),
  };
  const band = clamp(
    input.band,
    ranges.bottomBand.min,
    Math.min(ranges.bottomBand.max, height - header.height - 2 * minShelfGap),
    base.band,
  );
  const count = clamp(
    input.shelves?.count,
    ranges.shelves.min,
    Math.min(
      ranges.shelves.max,
      Math.max(ranges.shelves.min, Math.floor((height - header.height - band) / minShelfGap)),
    ),
    base.shelves.count,
  );
  const shelvesBase = { ...base.shelves, count };
  const spacingMax = maxSpacing({ height, header, band, shelves: shelvesBase });
  const spacing =
    input.shelves?.spacing === null || input.shelves?.spacing === undefined
      ? null
      : clamp(input.shelves.spacing, minShelfGap, spacingMax, spacingMax);
  return {
    height,
    width: inRange(input.width, ranges.width),
    depth: inRange(input.depth, ranges.depth),
    header,
    sideTop: oneOf(input.sideTop, catalog.sideTops),
    band,
    shelves: {
      count,
      spacing,
      lip: inRange(input.shelves?.lip, ranges.lip),
      tilted: !!input.shelves?.tilted,
    },
    base: oneOf(input.base, catalog.bases),
    load: input.load === null || input.load === undefined ? null : clamp(input.load, 0, 500, 0),
    color: oneOf(input.color, catalog.colors),
    qty: clamp(input.qty, 1, maxQuantity, 1),
  };
}

/** The board advised for a load per shelf, or "sur-devis" (too heavy: the shop advises). */
export function adviceFor(catalog: DisplayCatalog, kg: number) {
  const sorted = [...catalog.loadAdvice].sort((a, b) => a.maxKgPerShelf - b.maxKgPerShelf);
  return (sorted.find((row) => kg <= row.maxKgPerShelf) ?? sorted.at(-1))?.board ?? "sur-devis";
}

// `?c=`: base64url JSON, never trusted (decoded, then normalized).

const encoded = z.object({
  h: z.number(),
  w: z.number(),
  d: z.number(),
  hs: z.string().max(30),
  hh: z.number(),
  st: z.string().max(30),
  b: z.number(),
  n: z.number(),
  sp: z.number().nullable(),
  l: z.number(),
  ti: z.boolean(),
  ba: z.string().max(30),
  kg: z.number().nullable(),
  c: z.string().max(30),
  q: z.number(),
});

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string) {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

export function encodeDisplay(config: DisplayConfig) {
  return toBase64Url(
    JSON.stringify({
      h: config.height,
      w: config.width,
      d: config.depth,
      hs: config.header.shape,
      hh: config.header.height,
      st: config.sideTop,
      b: config.band,
      n: config.shelves.count,
      sp: config.shelves.spacing,
      l: config.shelves.lip,
      ti: config.shelves.tilted,
      ba: config.base,
      kg: config.load,
      c: config.color,
      q: config.qty,
    }),
  );
}

export function decodeDisplay(text: string | null | undefined, catalog: DisplayCatalog) {
  if (text && text.length <= 2000) {
    try {
      const parsed = encoded.safeParse(JSON.parse(fromBase64Url(text)));
      if (parsed.success) {
        const v = parsed.data;
        return normalizeDisplay(
          {
            height: v.h,
            width: v.w,
            depth: v.d,
            header: { shape: v.hs as HeaderShape, height: v.hh },
            sideTop: v.st as SideTop,
            band: v.b,
            shelves: { count: v.n, spacing: v.sp, lip: v.l, tilted: v.ti },
            base: v.ba as Base,
            load: v.kg,
            color: v.c as DisplayColor,
            qty: v.q,
          },
          catalog,
        );
      }
    } catch {
      // Not base64 or not JSON: a mangled link starts afresh.
    }
  }
  return defaultDisplay(catalog);
}
