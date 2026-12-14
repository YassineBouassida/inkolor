import * as z from "zod";
import type { Localized } from "@/db/schema";
import type { Face } from "@/lib/box/types";

// The box configurator's state (docs/SUR-MESURE.md §3) and its catalogue. Pure: the page, the
// URL (`?c=`) and, in P2.7, the server's own checks use the same rules.

export type BoardColor = "brun" | "blanc";
export type Dims = { L: number; W: number; H: number };

export type BoxCatalogSize = Dims & {
  hint: Localized | null;
  white: boolean;
  activities: string[];
  /** Per piece in millimes HT; null = "Sur devis". */
  priceBrown: number | null;
  priceWhite: number | null;
};

export type BoxCatalogModel = {
  id: string;
  /** Kept with a quote request: the configuration was made with this version of the model. */
  version: number;
  name: Localized;
  standard: string;
  boardColors: BoardColor[];
  boardGrades: string[];
  thicknessMm: Record<string, number>;
  faces: Face[];
  limits: { L: [number, number]; W: [number, number]; H: [number, number] };
  qty: { step: number; default: number; recommended: number };
  sizes: BoxCatalogSize[];
};

export type PrintType = {
  id: string;
  label: Localized;
  hint?: Localized;
  /** Priced per piece (sérigraphie); otherwise always "Sur devis". */
  priced: boolean;
  colours?: number;
};

export type ConfiguratorSettings = {
  showPrices: boolean;
  /** 1900 = 19 %. */
  vatBasisPoints: number;
  /** Below this quantity the small-run print price applies. */
  smallRunThreshold: number;
  /** From this quantity the plates (clichés) are free. */
  plateFreeFromQty: number;
  /** Millimes HT per colour and printed face; null = "Sur devis". */
  printPrices: {
    perColourFaceMillimes: number | null;
    smallRunPerColourFaceMillimes: number | null;
    platePerColourFaceMillimes: number | null;
  };
  activities: { id: string; label: Localized }[];
  printTypes: PrintType[];
  infoTexts: Partial<Record<"delais" | "livraison" | "paiement", Localized>>;
};

export type BoxConfig = {
  model: string;
  size: Dims;
  /** Pieces: a whole number of packs. */
  qty: number;
  board: BoardColor;
  grade: string;
  zones: Face[];
  print: string | null;
  /** "Je n'ai pas de visuel": the shop designs it. */
  design: boolean;
};

export const maxQuantity = 1_000_000;

export function findSize(model: BoxCatalogModel, size: Dims) {
  return model.sizes.find((s) => s.L === size.L && s.W === size.W && s.H === size.H);
}

/** A size typed by the customer, not one of the model's standard sizes: always "Sur devis". */
export function isCustomSize(model: BoxCatalogModel, size: Dims) {
  return !findSize(model, size);
}

/** Can the box be made in white board at this size? */
export function whiteAvailable(model: BoxCatalogModel, size: Dims) {
  if (!model.boardColors.includes("blanc")) return false;
  // A model only made in white (étui) is white at any size; a custom size is the shop's call.
  if (!model.boardColors.includes("brun")) return true;
  return findSize(model, size)?.white ?? true;
}

/** Rounded up to a whole number of packs, at least one. */
export function packQuantity(model: BoxCatalogModel, qty: number) {
  const step = Math.max(1, model.qty.step);
  const packs = Math.max(1, Math.ceil((Number.isFinite(qty) ? qty : 0) / step));
  return Math.min(packs * step, Math.floor(maxQuantity / step) * step);
}

export function clampDim(model: BoxCatalogModel, key: keyof Dims, value: number) {
  const [min, max] = model.limits[key];
  return Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));
}

export function defaultConfig(model: BoxCatalogModel): BoxConfig {
  const first = model.sizes[0];
  const size = first
    ? { L: first.L, W: first.W, H: first.H }
    : { L: model.limits.L[0], W: model.limits.W[0], H: model.limits.H[0] };
  return {
    model: model.id,
    size,
    qty: packQuantity(model, model.qty.default),
    board: model.boardColors[0] ?? "brun",
    grade: model.boardGrades[0] ?? "",
    zones: [],
    print: null,
    design: false,
  };
}

/**
 * Any configuration made consistent with the catalogue: a known model, a size within its limits,
 * whole packs, a board colour and grade it offers, its own faces, a print type only with zones.
 */
export function normalize(
  input: Partial<BoxConfig>,
  models: BoxCatalogModel[],
  printTypes: PrintType[],
): BoxConfig {
  const model = models.find((m) => m.id === input.model) ?? models[0];
  const base = defaultConfig(model);
  const size = input.size
    ? {
        L: clampDim(model, "L", input.size.L),
        W: clampDim(model, "W", input.size.W),
        H: clampDim(model, "H", input.size.H),
      }
    : base.size;
  const qty = input.qty === undefined ? base.qty : packQuantity(model, input.qty);
  const colors = model.boardColors.filter(
    (color) => color === "brun" || whiteAvailable(model, size),
  );
  const board =
    input.board && colors.includes(input.board) ? input.board : (colors[0] ?? base.board);
  const grade = input.grade && model.boardGrades.includes(input.grade) ? input.grade : base.grade;
  const zones = model.faces.filter((face) => input.zones?.includes(face));
  const print =
    zones.length > 0 && printTypes.some((type) => type.id === input.print)
      ? (input.print ?? null)
      : null;
  return { model: model.id, size, qty, board, grade, zones, print, design: !!input.design };
}

/** Board thickness for the 3D and the dieline (mm). */
export function thickness(model: BoxCatalogModel, grade: string) {
  return model.thicknessMm[grade] ?? Object.values(model.thicknessMm)[0] ?? 3;
}

// `?c=`: the configuration as base64url JSON, short keys. Never trusted: decoded, then normalized.

const encoded = z.object({
  m: z.string().max(50),
  s: z.tuple([z.number(), z.number(), z.number()]),
  q: z.number(),
  b: z.string().max(10),
  g: z.string().max(50),
  z: z.array(z.string().max(20)).max(10),
  p: z.string().max(50).nullable(),
  d: z.boolean(),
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

export function encodeConfig(config: BoxConfig) {
  return toBase64Url(
    JSON.stringify({
      m: config.model,
      s: [config.size.L, config.size.W, config.size.H],
      q: config.qty,
      b: config.board,
      g: config.grade,
      z: config.zones,
      p: config.print,
      d: config.design,
    }),
  );
}

/** The configuration in a shared link, or the model's defaults when it can't be read. */
export function decodeConfig(
  text: string | null | undefined,
  models: BoxCatalogModel[],
  printTypes: PrintType[],
): BoxConfig {
  if (text && text.length <= 2000) {
    try {
      const parsed = encoded.safeParse(JSON.parse(fromBase64Url(text)));
      if (parsed.success) {
        const { m, s, q, b, g, z: zones, p, d } = parsed.data;
        return normalize(
          {
            model: m,
            size: { L: s[0], W: s[1], H: s[2] },
            qty: q,
            board: b as BoardColor,
            grade: g,
            zones: zones as Face[],
            print: p,
            design: d,
          },
          models,
          printTypes,
        );
      }
    } catch {
      // Not base64 or not JSON: a mangled link starts afresh.
    }
  }
  return normalize({}, models, printTypes);
}
