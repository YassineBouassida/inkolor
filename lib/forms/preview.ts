import type { Field, Product } from "./definition.ts";
import type { FormValues, SizeValue } from "./engine.ts";

// What the format preview draws (docs/PRODUCT-FORMS.md §4), computed from the product's
// `preview` and `artwork` rules and the customer's choices. Pure, so it's tested on the seed.

export type PreviewShape =
  | "sheet"
  | "folded"
  | "book"
  | "envelope"
  | "rollup"
  | "banner"
  | "canvas"
  | "panel"
  | "wall"
  | "round"
  | "oval"
  | "die-cut";

export type PreviewModel = {
  shape: PreviewShape;
  /** Finished size (trim), in mm. */
  widthMm: number;
  heightMm: number;
  /** Unit the customer chose the size in, for labels. */
  unit: "mm" | "cm";
  bleedMm: number;
  safeMm: number | null;
  cornerRadiusMm: number;
  panels: number;
  binding: string | null;
  /** Canvas: frame depth the print wraps around. */
  wrapMm: number;
  eyelets: boolean;
  /** Roll-up: area hidden by the foot. */
  bottomZoneMm: number;
  sides: 1 | 2;
  cutLine: boolean;
};

type PreviewSpec = {
  shape?: string;
  shapeFrom?: string;
  cornerFrom?: string;
  panelsFrom?: string;
  bindingFrom?: string;
  depthFrom?: string;
  eyeletsFrom?: string;
};

type ArtworkSpec = {
  bleedMm?: number;
  safeMm?: number;
  pagesFrom?: string;
  bottomZoneMm?: number;
  cutLineRequiredIf?: { field: string; equals?: unknown };
};

const stickerShapes: Record<string, PreviewShape> = {
  rond: "round",
  ovale: "oval",
  forme: "die-cut",
  carre: "sheet",
  rectangle: "sheet",
};

/** Rounded corners are drawn with this radius: an illustration, not a production value. */
const roundedCornerMm = 4;

/** "finishes:coins-arrondis" → is that option chosen in that field? */
function optionChosen(reference: string | undefined, values: FormValues) {
  if (!reference) return false;
  const [field, option] = reference.split(":");
  const value = values[field];
  return Array.isArray(value) ? value.includes(option) : value === option;
}

/** A number attached to the chosen option of a field (`panels`, `depthMm`…). */
function optionNumber(
  fields: Field[],
  fieldKey: string | undefined,
  values: FormValues,
  key: string,
) {
  if (!fieldKey) return undefined;
  const field = fields.find((f) => f.key === fieldKey);
  if (!field || !("options" in field) || !field.options) return undefined;
  const option = field.options.find((o) => o.value === values[fieldKey]);
  const number = option?.[key];
  return typeof number === "number" ? number : undefined;
}

function size(fields: Field[], values: FormValues) {
  for (const field of fields) {
    const value = values[field.key];
    if (field.type === "size" && value && typeof value === "object") {
      const { wMm, hMm } = value as SizeValue;
      if (wMm > 0 && hMm > 0) return { widthMm: wMm, heightMm: hMm, unit: field.unit };
    }
  }
  for (const field of fields) {
    const value = values[field.key] as Record<string, number> | undefined;
    if (field.type === "dimensions" && value?.w && value?.h) {
      const factor = field.unit === "cm" ? 10 : 1;
      return { widthMm: value.w * factor, heightMm: value.h * factor, unit: field.unit };
    }
  }
  return null;
}

export function previewModel(product: Product, values: FormValues): PreviewModel | null {
  const spec = (product.preview ?? null) as PreviewSpec | null;
  if (!spec) return null;
  const artwork = (product.artwork ?? {}) as ArtworkSpec;
  const fields = product.fields;

  let shape = (spec.shape ?? "sheet") as PreviewShape;
  if (spec.shapeFrom) shape = stickerShapes[String(values[spec.shapeFrom])] ?? "sheet";

  let found = size(fields, values);
  // Round stickers: a diameter instead of a size.
  if (shape === "round" && typeof values.diameter === "number" && values.diameter > 0) {
    found = { widthMm: values.diameter, heightMm: values.diameter, unit: "mm" };
  }
  if (!found) return null;
  let { widthMm, heightMm } = found;
  if (
    (values.orientation === "portrait" && widthMm > heightMm) ||
    (values.orientation === "paysage" && heightMm > widthMm)
  ) {
    [widthMm, heightMm] = [heightMm, widthMm];
  }

  const cutLineCondition = artwork.cutLineRequiredIf;
  return {
    shape,
    widthMm,
    heightMm,
    unit: found.unit,
    bleedMm: artwork.bleedMm ?? 0,
    safeMm: artwork.safeMm ?? null,
    cornerRadiusMm: optionChosen(spec.cornerFrom, values) ? roundedCornerMm : 0,
    panels: optionNumber(fields, spec.panelsFrom, values, "panels") ?? 1,
    binding: spec.bindingFrom ? String(values[spec.bindingFrom] ?? "") || null : null,
    wrapMm: optionNumber(fields, spec.depthFrom, values, "depthMm") ?? 0,
    eyelets: optionChosen(spec.eyeletsFrom, values),
    bottomZoneMm: artwork.bottomZoneMm ?? 0,
    sides: artwork.pagesFrom === "sides" && values.sides === "recto-verso" ? 2 : 1,
    cutLine: !!cutLineCondition && values[cutLineCondition.field] === cutLineCondition.equals,
  };
}

/**
 * Whether a file's proportions fit the format with its bleed (2 % tolerance). Files are
 * expected at the trim size plus bleed; a mismatch is shown in orange, never blocked.
 */
export function ratioMatches(model: PreviewModel, fileWidth: number, fileHeight: number) {
  const expected = (model.widthMm + 2 * model.bleedMm) / (model.heightMm + 2 * model.bleedMm);
  const actual = fileWidth / fileHeight;
  return Math.abs(actual - expected) / expected <= 0.02;
}
