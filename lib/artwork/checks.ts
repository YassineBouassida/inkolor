import type { Catalog, Product } from "../forms/definition.ts";
import { resolveOptions, type FormValues } from "../forms/engine.ts";
import type { PreviewModel } from "../forms/preview.ts";
import type { ArtworkFacts, BoxMm } from "./facts.ts";

// Badges for the customer's files (docs/PRODUCT-FORMS.md §5): green, orange or red, never
// blocking: the shop checks every file and sends a proof (BAT). Pure, so the form, the server
// and the back office give the same answer for the same file and choices.

export type CheckLevel = "ok" | "warn" | "error" | "info";
export type ArtworkCheck = {
  code:
    | "type"
    | "typeMismatch"
    | "unchecked"
    | "size"
    | "sizeScaled"
    | "noBleed"
    | "rotated"
    | "sizeMismatch"
    | "ratioMismatch"
    | "dpi"
    | "lowDpi"
    | "veryLowDpi"
    | "cmyk"
    | "rgb"
    | "pages"
    | "pagesMismatch"
    | "singlePdf";
  level: CheckLevel;
  params?: Record<string, number | string>;
};

type ArtworkRules = {
  minDpi?: number;
  pages?: number;
  pagesFrom?: string;
  scaleAllowed?: string;
  singleMultipagePdf?: boolean;
};

/** A product, or anything with its `artwork` rules (not part of the form schema's type). */
type WithArtwork = Record<string, unknown> & { artwork?: unknown };

const toleranceMm = 1;
const ratioTolerance = 0.02;

const near = (a: BoxMm, w: number, h: number, tolerance = toleranceMm) =>
  Math.abs(a.wMm - w) <= tolerance && Math.abs(a.hMm - h) <= tolerance;
const round = (mm: number) => Math.round(mm * 10) / 10;

/** "1:10" → 10: the file may be drawn at a tenth of the size (large formats). */
function scaleFactor(rules: ArtworkRules) {
  const match = /^1:(\d+)$/.exec(rules.scaleAllowed ?? "");
  return match ? Number(match[1]) : null;
}

/** The size the file should be: the trim, the canvas wrap and the bleed on each side. */
export function expectedSizeMm(model: PreviewModel) {
  const extra = 2 * (model.bleedMm + model.wrapMm);
  return {
    withBleed: { wMm: model.widthMm + extra, hMm: model.heightMm + extra },
    trim: { wMm: model.widthMm + 2 * model.wrapMm, hMm: model.heightMm + 2 * model.wrapMm },
  };
}

function pdfSizeCheck(
  pdf: NonNullable<ArtworkFacts["pdf"]>,
  model: PreviewModel,
  rules: ArtworkRules,
): ArtworkCheck {
  const { withBleed, trim } = expectedSizeMm(model);
  const expected = { w: round(withBleed.wMm), h: round(withBleed.hMm) };
  const page = pdf.media;
  // A trim box set apart from the page (crop marks around it): the trim must match it and the
  // bleed (or the page) must cover the bleed.
  if (pdf.trim && !near(pdf.trim, page.wMm, page.hMm)) {
    if (near(pdf.trim, trim.wMm, trim.hMm)) {
      const outer = pdf.bleed ?? page;
      return outer.wMm >= withBleed.wMm - toleranceMm && outer.hMm >= withBleed.hMm - toleranceMm
        ? { code: "size", level: "ok", params: expected }
        : { code: "noBleed", level: "warn", params: { bleed: model.bleedMm } };
    }
    if (near(pdf.trim, trim.hMm, trim.wMm)) return { code: "rotated", level: "warn" };
  } else {
    if (near(page, withBleed.wMm, withBleed.hMm))
      return { code: "size", level: "ok", params: expected };
    if (model.bleedMm > 0 && near(page, trim.wMm, trim.hMm)) {
      return { code: "noBleed", level: "warn", params: { bleed: model.bleedMm } };
    }
    const scale = scaleFactor(rules);
    if (scale && near(page, withBleed.wMm / scale, withBleed.hMm / scale)) {
      return { code: "sizeScaled", level: "ok", params: { scale: `1:${scale}` } };
    }
    if (near(page, withBleed.hMm, withBleed.wMm) || near(page, trim.hMm, trim.wMm)) {
      return { code: "rotated", level: "warn" };
    }
  }
  const actual = pdf.trim && !near(pdf.trim, page.wMm, page.hMm) ? pdf.trim : page;
  return {
    code: "sizeMismatch",
    level: "warn",
    params: { w: round(actual.wMm), h: round(actual.hMm), ew: expected.w, eh: expected.h },
  };
}

function imageChecks(
  image: NonNullable<ArtworkFacts["image"]>,
  model: PreviewModel | null,
  rules: ArtworkRules,
): ArtworkCheck[] {
  const checks: ArtworkCheck[] = [];
  if (model) {
    const { withBleed, trim } = expectedSizeMm(model);
    const ratio = image.widthPx / image.heightPx;
    const fits = (box: BoxMm) =>
      Math.abs(ratio - box.wMm / box.hMm) / (box.wMm / box.hMm) <= ratioTolerance;
    if (!fits(withBleed)) {
      if (model.bleedMm > 0 && fits(trim)) {
        checks.push({ code: "noBleed", level: "warn", params: { bleed: model.bleedMm } });
      } else if (fits({ wMm: withBleed.hMm, hMm: withBleed.wMm })) {
        checks.push({ code: "rotated", level: "warn" });
      } else {
        checks.push({ code: "ratioMismatch", level: "warn" });
      }
    }
    if (rules.minDpi) {
      // Resolution at print size: what the pixels give once stretched over the format.
      const dpi = Math.floor(
        Math.min(image.widthPx / (withBleed.wMm / 25.4), image.heightPx / (withBleed.hMm / 25.4)),
      );
      const params = { dpi, min: rules.minDpi };
      checks.push(
        dpi >= rules.minDpi
          ? { code: "dpi", level: "ok", params }
          : dpi >= rules.minDpi / 2
            ? { code: "lowDpi", level: "warn", params }
            : { code: "veryLowDpi", level: "error", params },
      );
    }
  }
  if (image.colour === "cmyk") checks.push({ code: "cmyk", level: "ok" });
  if (image.colour === "rgb") checks.push({ code: "rgb", level: "warn" });
  return checks;
}

/** Badges for one file, for the format chosen in the form (null: no format to compare with). */
export function fileChecks(
  facts: ArtworkFacts,
  model: PreviewModel | null,
  product: WithArtwork,
): ArtworkCheck[] {
  const rules = (product.artwork ?? {}) as ArtworkRules;
  const format = facts.format.toUpperCase();
  if (!facts.contentMatches) {
    return [{ code: "typeMismatch", level: "error", params: { format } }];
  }
  const checks: ArtworkCheck[] = [{ code: "type", level: "ok", params: { format } }];
  if (!facts.readable || (!facts.pdf && !facts.image)) {
    return [...checks, { code: "unchecked", level: "info" }];
  }
  if (facts.pdf && model) checks.push(pdfSizeCheck(facts.pdf, model, rules));
  if (facts.image) checks.push(...imageChecks(facts.image, model, rules));
  return checks;
}

/** Pages the artwork should have for these choices, or null when the form doesn't say. */
export function expectedPages(product: Product, catalog: Catalog, values: FormValues) {
  const rules = (product.artwork ?? {}) as ArtworkRules;
  if (rules.pages) return rules.pages;
  if (!rules.pagesFrom) return null;
  const value = values[rules.pagesFrom];
  if (typeof value === "number") return value;
  if (rules.pagesFrom === "sides") return value === "recto-verso" ? 2 : 1;
  const field = product.fields.find((f) => f.key === rules.pagesFrom);
  const option = field && resolveOptions(field, catalog).find((o) => o.value === value);
  return typeof option?.pages === "number" ? option.pages : null;
}

/** One badge for all the files together: their pages against what the choices need. */
export function pagesCheck(
  files: ArtworkFacts[],
  expected: number | null,
  product: WithArtwork,
): ArtworkCheck | null {
  const rules = (product.artwork ?? {}) as ArtworkRules;
  if (files.length === 0 || expected === null) return null;
  if (rules.singleMultipagePdf && files.length > 1) return { code: "singlePdf", level: "warn" };
  // Files that couldn't be read count as one page: the shop looks at them anyway.
  const count = files.reduce((sum, file) => sum + (file.pdf?.pages ?? 1), 0);
  return count === expected
    ? { code: "pages", level: "ok", params: { count } }
    : { code: "pagesMismatch", level: "warn", params: { count, expected } };
}
