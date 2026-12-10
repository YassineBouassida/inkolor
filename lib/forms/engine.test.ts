import { describe, expect, it } from "vitest";
import { readSeed } from "@/db/seed-data";
import { catalogSchema, productSchema, type Catalog, type Field, type Product } from "./definition";
import {
  buildZodSchema,
  checkProduct,
  defaultValues,
  formFields,
  isVisible,
  quoteReasons,
  resolveOptions,
  resolveTiers,
  visibleFieldKeys,
  visibleValues,
  type FormValues,
} from "./engine";

// Runs against the real seed: every product, every rule (docs/PLAN.md P1.5, "Done when").

const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
  "products.json",
);
const catalog: Catalog = catalogSchema.parse(seed);
const products: Product[] = seed.products.map((product) => productSchema.parse(product));
const bySlug = (slug: string) => products.find((product) => product.slug === slug)!;

/** A value a customer could pick for a field that has no default. */
function sample(field: Field): unknown {
  switch (field.type) {
    case "select":
    case "cards":
      return resolveOptions(field, catalog)[0].value;
    case "checkboxes":
      return [resolveOptions(field, catalog)[0].value];
    case "toggle":
      return false;
    case "number":
      return field.min;
    case "text":
    case "textarea":
      return "Exemple";
    case "size":
      return { preset: field.presets[0].value };
    case "dimensions":
      return Object.fromEntries(field.axes.map((axis) => [axis, field.min]));
    case "quantity":
      return resolveTiers(field, catalog)?.[0] ?? field.min ?? 1;
    case "file":
      return [crypto.randomUUID()];
  }
}

/** Defaults, plus a sample for every visible required field without one. */
function validValues(product: Product): FormValues {
  const values = defaultValues(product, catalog);
  for (const field of formFields(product, catalog)) {
    if (field.required && values[field.key] === undefined && isVisible(field, values)) {
      values[field.key] = sample(field);
    }
  }
  return values;
}

function issues(product: Product, values: FormValues) {
  const result = buildZodSchema(product, catalog).safeParse(values);
  return result.success ? [] : result.error.issues;
}

describe("seed/products.json", () => {
  it("has a valid catalogue and 21 valid products", () => {
    expect(products).toHaveLength(21);
  });

  it.each(products.map((product) => [product.slug, product] as const))(
    "%s is consistent with the catalogue",
    (_, product) => {
      expect(checkProduct(product, catalog)).toEqual([]);
    },
  );
});

describe("buildZodSchema on every product", () => {
  it.each(products.map((product) => [product.slug, product] as const))(
    "%s: the defaults (completed where required) are valid",
    (_, product) => {
      expect(issues(product, validValues(product))).toEqual([]);
    },
  );

  it.each(products.map((product) => [product.slug, product] as const))(
    "%s: an empty form lists every visible required field",
    (_, product) => {
      const required = formFields(product, catalog)
        .filter((field) => field.required && isVisible(field, {}))
        .map((field) => field.key);
      const missing = issues(product, {})
        .filter((issue) => issue.message === "required")
        .map((issue) => issue.path[0]);
      expect(missing.sort()).toEqual(required.sort());
    },
  );
});

// Every rule of every product: each of its constraints fails alone, and a value meeting all of
// them passes.
const rules = products.flatMap((product) =>
  (product.rules ?? []).map((rule, index) => ({ product, rule, index })),
);

describe("cross-field rules", () => {
  it("exist in the seed", () => {
    expect(rules.length).toBeGreaterThan(0);
  });

  for (const { product, rule, index } of rules) {
    const target = formFields(product, catalog).find((field) => field.key === rule.then.field)!;
    if (target.type !== "number") throw new Error(`Rule target ${rule.then.field} isn't a number`);
    const condition = rule.if;
    const trigger =
      "equals" in condition ? condition.equals : "in" in condition ? condition.in[0] : undefined;
    const base = { ...validValues(product), [condition.field]: trigger };
    const { min, max, multipleOf } = rule.then;
    const meets = (value: number, skip?: string) =>
      (skip === "min" || min === undefined || value >= min) &&
      (skip === "max" || max === undefined || value <= max) &&
      (skip === "multipleOf" || multipleOf === undefined || value % multipleOf === 0);
    const range = Array.from({ length: target.max - target.min + 1 }, (_, i) => target.min + i);
    const ruleIssues = (value: number) =>
      issues(product, { ...base, [target.key]: value }).filter(
        (issue) => issue.message === "rule" && issue.path[0] === target.key,
      );

    for (const constraint of ["min", "max", "multipleOf"] as const) {
      if (rule.then[constraint] === undefined) continue;
      it(`${product.slug} rule ${index}: breaking "${constraint}" fails`, () => {
        const broken = range.find((value) => meets(value, constraint) && !meets(value));
        expect(broken, "no value breaks only this constraint").toBeDefined();
        const found = ruleIssues(broken!);
        expect(found).toHaveLength(1);
        expect((found[0] as { params?: { rule: number } }).params?.rule).toBe(index);
      });
    }

    it(`${product.slug} rule ${index}: a value meeting it passes`, () => {
      const good = range.find((value) => meets(value));
      expect(ruleIssues(good!)).toEqual([]);
    });
  }

  it("lets a rule allow values between input steps (dos carré collé: 42 pages)", () => {
    const brochures = bySlug("brochures-catalogues");
    const values = { ...validValues(brochures), binding: "dos-carre-colle", pages: 42 };
    expect(issues(brochures, values)).toEqual([]);
  });
});

describe("showIf", () => {
  const stickers = bySlug("stickers-etiquettes");

  it("drops hidden fields before validating, so a stale value can't block", () => {
    const values = { ...validValues(stickers), shape: "rond", diameter: 50, dimensions: { w: -1 } };
    const result = buildZodSchema(stickers, catalog).safeParse(values);
    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty("dimensions");
    expect(result.data).toHaveProperty("diameter", 50);
  });

  it("validates a field once it shows", () => {
    const values = { ...validValues(stickers), shape: "carre", dimensions: { w: 5, h: 40 } };
    expect(issues(stickers, values).map((issue) => [issue.path.join("."), issue.message])).toEqual([
      ["dimensions.w", "min"],
    ]);
  });

  it("hides a field when the field it depends on is hidden", () => {
    const fields: Field[] = [
      { key: "a", type: "toggle", label: { fr: "A" } },
      { key: "b", type: "text", label: { fr: "B" }, showIf: { field: "a", equals: true } },
      { key: "c", type: "text", label: { fr: "C" }, showIf: { field: "b", equals: "x" } },
    ];
    expect(visibleValues(fields, { a: false, b: "x", c: "y" })).toEqual({ a: false });
    expect([...visibleFieldKeys(fields, { a: false, b: "x" })]).toEqual(["a"]);
    expect([...visibleFieldKeys(fields, { a: true, b: "x" })]).toEqual(["a", "b", "c"]);
  });
});

describe("field types", () => {
  const cards = bySlug("cartes-de-visite");
  const base = validValues(cards);

  it("takes a preset's size from the catalogue, whatever the browser sent", () => {
    const result = buildZodSchema(cards, catalog).parse({
      ...base,
      format: { preset: "standard", wMm: 1, hMm: 1 },
    }) as FormValues;
    expect(result.format).toEqual({ preset: "standard", wMm: 85, hMm: 55 });
  });

  it("checks a custom size against the product's limits (mm)", () => {
    expect(issues(cards, { ...base, format: { preset: "custom", wMm: 90, hMm: 50 } })).toEqual([]);
    expect(
      issues(cards, { ...base, format: { preset: "custom", wMm: 30, hMm: 500 } }).map((issue) => [
        issue.path.join("."),
        issue.message,
      ]),
    ).toEqual([
      ["format.wMm", "min"],
      ["format.hMm", "max"],
    ]);
  });

  it("refuses a custom size where the product has none", () => {
    const depliants = bySlug("depliants");
    const values = { ...validValues(depliants), format: { preset: "custom", wMm: 200, hMm: 200 } };
    expect(issues(depliants, values).map((issue) => issue.message)).toEqual(["invalid"]);
  });

  it("only accepts the listed quantity tiers", () => {
    expect(issues(cards, { ...base, quantity: 300 }).map((issue) => issue.message)).toEqual([
      "invalid",
    ]);
    expect(issues(cards, { ...base, quantity: 1000 })).toEqual([]);
  });

  it("checks a free quantity against its limits", () => {
    const baches = bySlug("baches-banderoles");
    expect(issues(baches, { ...validValues(baches), quantity: 101 })[0].message).toBe("max");
  });

  it("refuses an option that isn't in the list", () => {
    expect(issues(cards, { ...base, paper: "papier-or" })[0]).toMatchObject({
      path: ["paper"],
      message: "invalid",
    });
    expect(issues(cards, { ...base, finishes: ["dorure", "dorure"] })[0].message).toBe("invalid");
  });

  it("drops anything that isn't a field, like a price sent by the browser", () => {
    const result = buildZodSchema(cards, catalog).parse({ ...base, price: 1, total: 0 });
    expect(result).not.toHaveProperty("price");
    expect(result).not.toHaveProperty("total");
  });

  it("limits text length and the number of files", () => {
    expect(issues(cards, { ...base, notes: "x".repeat(1001) })[0].message).toBe("maxLength");
    const deco = bySlug("deco-murale");
    const files = Array.from({ length: 6 }, () => crypto.randomUUID());
    expect(issues(deco, { ...validValues(deco), wallPhotos: files })[0].message).toBe("maxFiles");
    expect(issues(deco, { ...validValues(deco), wallPhotos: ["not-an-id"] })[0].message).toBe(
      "invalid",
    );
  });
});

describe("quoteReasons", () => {
  it("is empty for a standard 2D configuration", () => {
    const cards = bySlug("cartes-de-visite");
    expect(quoteReasons(cards, catalog, validValues(cards))).toEqual([]);
  });

  it("lists options that force a quote, like graphic design by the team", () => {
    const cards = bySlug("cartes-de-visite");
    expect(quoteReasons(cards, catalog, { ...validValues(cards), design: "service" })).toEqual([
      { kind: "option", field: "design", value: "service" },
    ]);
  });

  it("always applies to quote-only products", () => {
    const project = bySlug("projet-sur-mesure");
    expect(quoteReasons(project, catalog, validValues(project))).toContainEqual({
      kind: "product",
    });
  });

  it("ignores options of hidden fields", () => {
    const product: Product = {
      ...bySlug("cartes-de-visite"),
      fields: [
        { key: "gold", type: "toggle", label: { fr: "Dorure" } },
        {
          key: "foil",
          type: "select",
          label: { fr: "Feuille" },
          showIf: { field: "gold", equals: true },
          options: [{ value: "special", label: { fr: "Spéciale" }, forcesQuote: true }],
        },
      ],
    };
    const noCommon = { ...catalog, commonFields: [] };
    expect(quoteReasons(product, noCommon, { gold: false, foil: "special" })).toEqual([]);
    expect(quoteReasons(product, noCommon, { gold: true, foil: "special" })).toEqual([
      { kind: "option", field: "foil", value: "special" },
    ]);
  });
});
