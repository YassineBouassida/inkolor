# Dynamic product forms

There is **one form engine**, not one form per product. Every product in `seed/products.json`
describes its fields; the engine renders the form, builds the zod schema, shows a live format
preview, and sends the choices to the server for pricing. Adding a product means adding JSON,
not code.

## 1. Data model

```ts
type Localized = { fr: string; ar?: string; en?: string };

type Product = {
  slug: string;
  category: string;                       // categories[].slug
  kind: "2d" | "quote";                   // 3D models live in seed/configurator.json (docs/SUR-MESURE.md)
  name: Localized;
  summary?: Localized;
  pricing:
    | { mode: "grid"; keys: string[]; addons?: string[]; derived?: Record<string, string> }
    | { mode: "area"; materialKey: string; minAreaM2: number; addons?: string[] }
    | { mode: "quote" };
  artwork?: ArtworkRules;
  preview?: PreviewSpec;
  fields: Field[];                        // + commonFields, appended by the engine
  rules?: Rule[];                         // cross-field validation
  configurator?: string;                  // route of the 3D configurator for this product, e.g. "/sur-mesure/boites"
};

type Condition =
  | { field: string; equals: unknown } | { field: string; notEquals: unknown }
  | { field: string; in: unknown[] };

type Option = { value: string; label: Localized; hint?: Localized; forcesQuote?: boolean; [extra: string]: unknown };

type FieldBase = { key: string; label: Localized; hint?: Localized; required?: boolean; showIf?: Condition; default?: unknown };

type Field = FieldBase & (
  | { type: "select" | "cards"; options?: Option[]; optionsFrom?: string }   // optionsFrom → optionSets
  | { type: "checkboxes"; options: Option[] }
  | { type: "toggle"; forcesQuoteIfTrue?: boolean }
  | { type: "number"; min: number; max: number; step?: number }
  | { type: "text" | "textarea"; maxLength?: number }
  | { type: "size"; unit: "mm" | "cm"; presets: { value: string; label: Localized; w: number; h: number }[];
      allowCustom: boolean; custom?: { minW: number; maxW: number; minH: number; maxH: number } } // w/h always stored in mm
  | { type: "dimensions"; axes: ("w" | "h" | "l" | "d")[]; unit: "mm" | "cm"; min: number; max: number }
  | { type: "quantity"; tiersFrom?: string; mode?: "tiers" | "free"; min?: number; max?: number }
  | { type: "file"; accept: string[]; maxFiles: number }                  // extra files (photos of a wall, a vehicle…)
);

type Rule = { if: Condition; then: { field: string; min?: number; max?: number; multipleOf?: number }; message: Localized };

type ArtworkRules = {
  bleedMm?: number; safeMm?: number; minDpi?: number;
  pages?: number; pagesFrom?: string;     // fixed page count, or derived from a field (sides, pages, type)
  optional?: boolean; accept?: string[];  // default accept: pdf, ai, eps, jpg, png, tiff
  singleMultipagePdf?: boolean; templateRequired?: boolean; cutLineRequiredIf?: Condition;
  scaleAllowed?: string; bottomZoneMm?: number; wrapMmFrom?: string;
};
```

Store products in the database (`products` table with a `schema` JSON column, versioned).
`seed/products.json` is imported by `pnpm db:seed`. Orders keep a **copy of the schema version**
they were made with, so editing a product later never breaks old orders.

## 2. Rendering

`<ProductForm product={…} />` loops over `fields` + `commonFields`:

| type | Component | Notes |
|---|---|---|
| `select` | shadcn Select | for 5+ options |
| `cards` | radio cards (big tap targets) | for 2–5 options; shows `hint` |
| `checkboxes` | checkbox list | value is `string[]` |
| `toggle` | Switch | |
| `number` | number input with − / + | respects `step` |
| `text`, `textarea` | Input / Textarea | |
| `size` | preset cards + "Format personnalisé" → two inputs W × H | value `{ preset, wMm, hMm }` |
| `dimensions` | 2 or 3 number inputs on one row | value `{ w, h, … }` in the field's unit |
| `quantity` | tier chips (100, 250, 500…) **with a unit price under each chip** once prices exist; or free input | |
| `file` | uploader (presigned R2), thumbnails | |

Behaviour:
- `showIf`: hidden fields are removed from the submitted values and from validation.
- `optionsFrom` / `tiersFrom` resolve against `optionSets`.
- Field order = JSON order. Group into steps only on mobile (one accordion section per field group) if the form is long.
- The **price box** is sticky (right column on desktop, bottom bar on mobile): unit price, total TTC, delay, "Ajouter au panier" or "Demander un devis".
- Any option with `forcesQuote: true` (or a toggle with `forcesQuoteIfTrue`) switches the button to "Demander un devis" and explains why in one line.
- All labels come from the JSON (`fr`), Arabic from the same JSON once filled (`ar`), falling back to `fr`.

## 3. Validation

- `buildZodSchema(product)` turns fields + rules into a zod object. Same function runs in the browser
  (react-hook-form resolver) and in the Server Action. Unit-test it for every product in the seed.
- `size` custom: check min/max from `custom`. `dimensions`: min/max per axis.
- `rules` give cross-field errors (e.g. saddle-stitch pages must be a multiple of 4).

## 4. Live format preview (replaces the 2D editor)

A small SVG next to the form, drawn from the chosen values. **No editing**, just "what am I ordering":
- Trim box to scale (proportional), bleed zone (dashed red), safe zone (dashed grey), dimensions labelled.
- `preview.shape`: `sheet`, `folded` (panels from `fold`), `book` (spine on the left), `envelope`, `rollup` (base + bottom zone), `banner` (eyelets as dots), `canvas` (side depth), `panel`, `wall` (person silhouette for scale), stickers by `shape`.
- Rounded corners when `coins-arrondis` is ticked. Recto/verso toggle when two sides.
- When the customer uploads a file, show its first page (pdf.js) or the image inside the trim box. Highlight in orange if the file ratio doesn't match the format.

## 5. Artwork upload and checks

Customers can upload now, or after ordering from their account. Checks run on the server after upload
and show as green / orange / red badges. **Orange and red never block the order**; the shop checks and sends a proof (BAT).

| Check | How |
|---|---|
| File type | extension + magic bytes |
| PDF page size = trim + 2 × bleed (±1 mm) | pdf-lib |
| Page count matches `pages` / `pagesFrom` | pdf-lib |
| Image resolution ≥ `minDpi` at print size | sharp metadata (pixels ÷ inches) |
| RGB instead of CMYK | warning only |
| Fonts embedded, vector cut line present | Phase 3 (Ghostscript / pdffonts worker) |

Downloadable **templates** per product/format (PDF with trim, bleed and safe zones) are generated
from the same numbers. Phase 1 nice-to-have, required for `templateRequired` products.

## 6. Pricing (server only)

`price(productSchema, values, priceTables) → { unitMillimes, totalMillimes, vatMillimes, delayDays } | { quote: true, reason }`

- **grid**: the admin fills a table per product. Row = combination of `keys` values, columns = quantity tiers, cell = total price for that tier.
  `derived` keys are computed before lookup (stickers: `sizeBand` from diameter/dimensions).
  `addons` are extra per-unit, per-order (setup, e.g. dorure plate) or percentage amounts set per option.
- **area**: `max(area m², minAreaM2) × price per m² of the material × quantity` + add-ons (per m², per linear metre, per piece).
- **quote**: no price, always a quote request.
- Express delay = admin-set percentage surcharge.
- **If any needed cell is empty, return `{ quote: true }`.** That's how the site starts on day one: everything is "Sur devis" until the shop fills prices.

As built (P3.1, `lib/pricing/price.ts`, rows of `product_prices`):
- A row's `combo` is `key=value;key=value` in the order of `pricing.keys` (grid), `material=<value>`
  (area) or `field=option` (add-on). A hidden field is empty (`lamination=`), a toggle is `oui`,
  a size is its preset. Custom sizes on a grid product are always on quote.
- Grid cells have `unit: "tier"` and the tier in `quantity`; a quantity between tiers is on quote.
- Add-on units: `piece` (× quantity), `order` (once), `m2` and `linear_m` (area products, per
  piece's billed area or edge), `percent` (of the base, in hundredths of a percent).
- Express is the add-on row `turnaround=express`, unit `percent`, applied to base + add-ons.
- A chosen add-on option without a row is on quote, even a plain one: the shop enters 0 for an
  option that costs nothing extra. Nothing is ever guessed.
- Delays are not returned yet: they wait for the shop's standard and express delays (PLAN.md,
  open question 6).

## 7. Products in the seed

| Slug | Kind | Pricing | Notes |
|---|---|---|---|
| cartes-de-visite | 2d | grid | dorure / vernis = add-ons |
| flyers | 2d | grid | |
| depliants | 2d | grid | preview shows panels |
| affiches | 2d | grid | |
| brochures-catalogues | 2d | grid | page rules; couverture rigide → quote |
| menus-restaurant | 2d | grid | simili-cuir cover → quote |
| papier-en-tete, enveloppes, chemises-a-rabats | 2d | grid | |
| stickers-etiquettes | 2d | grid | derived size band; cut line for custom shapes |
| roll-up | 2d | grid | |
| baches-banderoles, adhesifs-vitrophanie, panneaux-rigides, deco-murale | 2d | area | installation → quote |
| toiles-canvas | 2d | grid | |
| packaging-sur-mesure, plv-presentoirs | quote | quote | link to the 3D configurators (Phase 2); form kept for non-standard jobs |
| projet-sur-mesure | quote | quote | generic custom-job form on `/sur-mesure` |
| covering-vehicule, signaletique-enseignes | quote | quote | photo uploads |

The option lists are a reasonable starting point for a Tunisian print shop. **The shop must confirm
the papers, weights, formats and finishes they really offer** before launch (see open questions in PLAN.md).
