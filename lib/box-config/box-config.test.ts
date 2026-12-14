import { describe, expect, it } from "vitest";
import {
  decodeConfig,
  defaultConfig,
  encodeConfig,
  normalize,
  type BoxCatalogModel,
  type ConfiguratorSettings,
} from "./config";
import { sizesThatFit } from "./find";
import { boxPrice } from "./price";

// Test fixtures only: the real prices are entered by the shop in the back office.
const mailer: BoxCatalogModel = {
  id: "mailer-0427",
  version: 1,
  name: { fr: "Boîte d'expédition à rabat" },
  standard: "FEFCO 0427",
  boardColors: ["brun", "blanc"],
  boardGrades: ["simple-cannelure", "micro-cannelure"],
  thicknessMm: { "simple-cannelure": 3, "micro-cannelure": 1.5 },
  faces: ["top", "front", "back", "left", "right", "bottom", "inside-top"],
  limits: { L: [80, 600], W: [60, 450], H: [20, 250] },
  qty: { step: 50, default: 100, recommended: 500 },
  sizes: [
    {
      L: 150,
      W: 100,
      H: 50,
      hint: null,
      white: true,
      activities: [],
      priceBrown: 1200,
      priceWhite: 1500,
    },
    {
      L: 300,
      W: 220,
      H: 100,
      hint: null,
      white: false,
      activities: [],
      priceBrown: 2500,
      priceWhite: null,
    },
    {
      L: 340,
      W: 250,
      H: 60,
      hint: null,
      white: true,
      activities: [],
      priceBrown: null,
      priceWhite: null,
    },
  ],
};
const etui: BoxCatalogModel = {
  ...mailer,
  id: "etui-tuck",
  boardColors: ["blanc"],
  boardGrades: ["carton-compact-350"],
  thicknessMm: { "carton-compact-350": 0.5 },
  faces: ["front", "back", "left", "right", "top", "bottom"],
  qty: { step: 100, default: 500, recommended: 1000 },
};
const models = [mailer, etui];

const settings: ConfiguratorSettings = {
  showPrices: true,
  vatBasisPoints: 1900,
  smallRunThreshold: 100,
  plateFreeFromQty: 1000,
  printPrices: {
    perColourFaceMillimes: 300,
    smallRunPerColourFaceMillimes: 500,
    platePerColourFaceMillimes: 40000,
  },
  activities: [],
  printTypes: [
    { id: "serigraphie-1", label: { fr: "1 couleur" }, priced: true, colours: 1 },
    { id: "serigraphie-2", label: { fr: "2 couleurs" }, priced: true, colours: 2 },
    { id: "numerique", label: { fr: "Numérique" }, priced: false },
  ],
  infoTexts: {},
};

describe("configuration", () => {
  it("starts from the model's first size, default quantity, first board", () => {
    expect(defaultConfig(mailer)).toEqual({
      model: "mailer-0427",
      size: { L: 150, W: 100, H: 50 },
      qty: 100,
      board: "brun",
      grade: "simple-cannelure",
      zones: [],
      print: null,
      design: false,
    });
  });

  it("keeps a configuration within what the model offers", () => {
    const config = normalize(
      {
        model: "mailer-0427",
        size: { L: 5000, W: 10, H: 99.6 },
        qty: 120,
        board: "blanc",
        grade: "unknown",
        zones: ["front", "front", "nowhere" as never, "top"],
        print: "serigraphie-1",
      },
      models,
      settings.printTypes,
    );
    expect(config).toMatchObject({
      size: { L: 600, W: 60, H: 100 },
      // Whole packs of 50, rounded up.
      qty: 150,
      grade: "simple-cannelure",
      // In the model's order, once each.
      zones: ["top", "front"],
      print: "serigraphie-1",
    });
    // White board where the size allows it only.
    expect(normalize({ size: { L: 300, W: 220, H: 100 }, board: "blanc" }, models, []).board).toBe(
      "brun",
    );
    // No print type without a zone.
    expect(
      normalize({ zones: [], print: "serigraphie-1" }, models, settings.printTypes).print,
    ).toBe(null);
    // An unknown model falls back to the first one; a white-only model stays white.
    expect(normalize({ model: "nope" }, models, []).model).toBe("mailer-0427");
    expect(normalize({ model: "etui-tuck", board: "brun" }, models, []).board).toBe("blanc");
  });

  it("goes through the URL and back, and never trusts it", () => {
    const config = normalize(
      {
        size: { L: 300, W: 220, H: 100 },
        qty: 500,
        zones: ["top"],
        print: "numerique",
        design: true,
      },
      models,
      settings.printTypes,
    );
    const text = encodeConfig(config);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeConfig(text, models, settings.printTypes)).toEqual(config);
    for (const garbage of [null, "", "%%%", "e30", btoa('{"m":1}'), "x".repeat(3000)]) {
      expect(decodeConfig(garbage, models, settings.printTypes)).toEqual(defaultConfig(mailer));
    }
  });
});

describe("price", () => {
  const config = (change: Partial<ReturnType<typeof defaultConfig>>) =>
    normalize({ ...defaultConfig(mailer), ...change }, models, settings.printTypes);

  it("is the board per piece, TTC, without printing", () => {
    expect(boxPrice(mailer, config({ qty: 100 }), settings)).toMatchObject({
      kind: "price",
      board: 1200,
      print: 0,
      unitHt: 1200,
      unitTtc: 1428,
      plates: 0,
      totalHt: 120000,
      vat: 22800,
      totalTtc: 142800,
    });
  });

  it("adds sérigraphie per colour and face, and the plates below the free quantity", () => {
    const price = boxPrice(
      mailer,
      config({ qty: 200, zones: ["top", "front"], print: "serigraphie-2", board: "blanc" }),
      settings,
    );
    // 2 colours × 2 faces × 0,300 = 1,200 per piece; plates 2 × 2 × 40,000.
    expect(price).toMatchObject({ board: 1500, print: 1200, unitHt: 2700, plates: 160000 });
    expect(price.kind === "price" && price.totalHt).toBe(2700 * 200 + 160000);
    // Small run: the higher price. Large run: free plates.
    expect(
      boxPrice(mailer, config({ qty: 50, zones: ["top"], print: "serigraphie-1" }), settings),
    ).toMatchObject({
      print: 500,
    });
    expect(
      boxPrice(mailer, config({ qty: 1000, zones: ["top"], print: "serigraphie-1" }), settings),
    ).toMatchObject({
      plates: 0,
    });
  });

  it("is a quote whenever a price is missing, and says why", () => {
    const reasons = (change: Partial<ReturnType<typeof defaultConfig>>, with_ = settings) => {
      const price = boxPrice(mailer, config(change), with_);
      return price.kind === "quote" ? price.reasons : [];
    };
    expect(reasons({ size: { L: 151, W: 100, H: 50 } })).toEqual(["customSize"]);
    expect(reasons({ size: { L: 340, W: 250, H: 60 } })).toEqual(["boardPrice"]);
    expect(reasons({ zones: ["top"], print: "numerique" })).toEqual(["printType"]);
    const noPrint = {
      ...settings,
      printPrices: { ...settings.printPrices, perColourFaceMillimes: null },
    };
    expect(reasons({ zones: ["top"], print: "serigraphie-1" }, noPrint)).toEqual(["printPrice"]);
    expect(reasons({}, { ...settings, showPrices: false })).toEqual(["hidden"]);
  });

  it("says when the print type is still to choose", () => {
    expect(boxPrice(mailer, config({ zones: ["top"] }), settings)).toMatchObject({
      kind: "price",
      printPending: true,
    });
  });
});

describe("trouver ma boîte", () => {
  const sizes = [
    { L: 150, W: 100, H: 50 },
    { L: 200, W: 150, H: 60 },
    { L: 340, W: 250, H: 60 },
    { L: 300, W: 220, H: 100 },
  ];
  it("suggests the smallest sizes the product fits in, any way round", () => {
    // 90 × 40 × 130 with 5 mm: 140 × 100 × 50 needed, so the first size fits it lying down.
    expect(sizesThatFit({ L: 90, W: 40, H: 130 }, 5, sizes)[0]).toEqual(sizes[0]);
    expect(sizesThatFit({ L: 180, W: 140, H: 55 }, 0, sizes)).toEqual([
      sizes[1],
      sizes[2],
      sizes[3],
    ]);
    expect(sizesThatFit({ L: 500, W: 100, H: 100 }, 0, sizes)).toEqual([]);
  });
});
