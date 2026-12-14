import { PDFDocument } from "pdf-lib";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  adviceFor,
  decodeDisplay,
  defaultDisplay,
  encodeDisplay,
  normalizeDisplay,
  type DisplayCatalog,
  type DisplayConfig,
} from "./config";
import { displaySVG } from "./drawing";
import {
  boardMm,
  displayBounds,
  displayParts,
  faceOutlines,
  partMatrix,
  shelfHeights,
} from "./geometry";
import { faceTemplate, inset } from "./template";

// The ranges of seed/configurator.json (placeholders until the shop confirms them).
const catalog: DisplayCatalog = {
  id: "presentoir-sol",
  version: 1,
  name: { fr: "Présentoir de sol en carton" },
  ranges: {
    height: { min: 120, max: 200, default: 160 },
    width: { min: 30, max: 80, default: 45 },
    depth: { min: 25, max: 50, default: 35 },
    headerHeight: { min: 10, max: 35, default: 20 },
    bottomBand: { min: 10, max: 35, default: 15 },
    shelves: { min: 2, max: 6, default: 4 },
    lip: { min: 3, max: 10, default: 5 },
  },
  headerShapes: ["arrondi", "droit"],
  sideTops: ["droit", "arrondi", "descendant-avant"],
  bases: ["aucun", "renforce", "avec-plinthe"],
  colors: ["brun", "blanc", "quadri"],
  loadAdvice: [
    { maxKgPerShelf: 5, board: "simple-cannelure" },
    { maxKgPerShelf: 12, board: "double-cannelure" },
    { maxKgPerShelf: 999, board: "sur-devis" },
  ],
};

const config = (change: Partial<DisplayConfig> = {}) =>
  normalizeDisplay({ ...defaultDisplay(catalog), ...change }, catalog);

describe("configuration", () => {
  it("keeps sizes within the ranges and the shelves within the body", () => {
    const c = normalizeDisplay(
      {
        height: 999,
        width: 1,
        header: { shape: "nope" as never, height: 90 },
        shelves: { count: 20, spacing: 3, lip: 50, tilted: true },
        qty: -4,
      },
      catalog,
    );
    expect(c).toMatchObject({ height: 200, width: 30, qty: 1 });
    expect(c.header).toEqual({ shape: "arrondi", height: 35 });
    expect(c.shelves).toMatchObject({ count: 6, spacing: 15, lip: 10, tilted: true });
  });

  it("goes through the URL and back, and never trusts it", () => {
    const c = config({
      height: 180,
      sideTop: "descendant-avant",
      load: 8,
      color: "quadri",
      qty: 25,
    });
    expect(decodeDisplay(encodeDisplay(c), catalog)).toEqual(c);
    for (const garbage of [null, "", "%%%", btoa("{}"), "x".repeat(3000)]) {
      expect(decodeDisplay(garbage, catalog)).toEqual(defaultDisplay(catalog));
    }
  });

  it("advises the board by load per shelf", () => {
    expect(adviceFor(catalog, 3)).toBe("simple-cannelure");
    expect(adviceFor(catalog, 12)).toBe("double-cannelure");
    expect(adviceFor(catalog, 2000)).toBe("sur-devis");
  });
});

describe("geometry", () => {
  const size = (c: DisplayConfig, k = 1) =>
    displayBounds(displayParts(c), k, 0).getSize(new Vector3());

  it("stands at its outer size once assembled", () => {
    const c = config();
    const s = size(c);
    expect(s.x).toBeCloseTo(c.width * 10, 0);
    expect(s.y).toBeCloseTo(c.height * 10, 0);
    expect(s.z).toBeCloseTo(c.depth * 10, 0);
  });

  it("spreads the shelves evenly from the band, or by the spacing given", () => {
    const c = config({ height: 160, header: { shape: "droit", height: 20 }, band: 15 });
    // Body 1400 mm, bottom shelf on the band (150), 4 shelves: every 312.5 mm.
    expect(shelfHeights(c)).toEqual([150, 462.5, 775, 1087.5]);
    const spaced = config({ shelves: { count: 4, spacing: 25, lip: 5, tilted: false } });
    expect(shelfHeights(spaced)).toEqual([150, 400, 650, 900]);
  });

  it("turns each printed face outwards", () => {
    const parts = displayParts(config());
    const normal = (id: string) =>
      new Vector3(0, 0, 1)
        .transformDirection(parts.find((part) => part.id === id)!.assembled)
        .toArray()
        .map((v) => Math.round(v) + 0);
    expect(normal("header")).toEqual([0, 0, 1]);
    expect(normal("band")).toEqual([0, 0, 1]);
    expect(normal("lip-1")).toEqual([0, 0, 1]);
    expect(normal("side-left")).toEqual([-1, 0, 0]);
    expect(normal("side-right")).toEqual([1, 0, 0]);
    expect(normal("shelf-1")).toEqual([0, 1, 0]);
  });

  it("gives each face its size and shape", () => {
    const c = config({ width: 50, depth: 30, header: { shape: "arrondi", height: 20 } });
    const faces = faceOutlines(c);
    expect(faces.fronton).toMatchObject({ w: 500, h: 200 });
    expect(faces["cote-gauche"]).toMatchObject({ w: 300, h: 1400 });
    expect(faces["bandeau-bas"]).toMatchObject({ w: 500 - 2 * boardMm, h: 150 });
    expect(faces.rebords).toMatchObject({ w: 500 - 2 * boardMm, h: 50 });
    // The right side is the left one mirrored: the front on its left.
    const descending = faceOutlines(config({ sideTop: "descendant-avant" }));
    const left = descending["cote-gauche"].outline;
    const right = descending["cote-droit"].outline;
    expect(Math.max(...left.filter((p) => p.x === 0).map((p) => p.y))).toBe(1400);
    expect(Math.max(...right.filter((p) => p.x === 0).map((p) => p.y))).toBeLessThan(1400);
  });

  it("keeps a descending side above the top shelf's lip", () => {
    const c = config({ sideTop: "descendant-avant" });
    const front = Math.min(
      ...faceOutlines(c)
        ["cote-gauche"].outline.filter((p) => p.x > 0 && p.y > 0)
        .map((p) => p.y),
    );
    expect(front).toBeGreaterThanOrEqual(shelfHeights(c).at(-1)! + c.shelves.lip * 10);
  });

  it("lies flat on the floor as a kit, nothing on top of anything", () => {
    const parts = displayParts(config({ base: "renforce" }));
    const boxes = parts.map((part) => displayBounds([part], 0, 0));
    for (const box of boxes) {
      expect(box.min.y).toBeGreaterThanOrEqual(-0.001);
      expect(box.max.y).toBeLessThanOrEqual(boardMm + 0.001);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const overlap =
          a.min.x < b.max.x - 0.1 &&
          b.min.x < a.max.x - 0.1 &&
          a.min.z < b.max.z - 0.1 &&
          b.min.z < a.max.z - 0.1;
        expect(overlap, `${parts[i].id} / ${parts[j].id}`).toBe(false);
      }
    }
  });

  it("tilts shelves around their front edge", () => {
    const parts = displayParts(
      config({ shelves: { count: 3, spacing: null, lip: 5, tilted: true } }),
    );
    const shelf = parts.find((part) => part.id === "shelf-2")!;
    const front = new Vector3(0, 0, 0).applyMatrix4(partMatrix(shelf, 1, 0));
    const back = new Vector3(0, shelf.h, 0).applyMatrix4(partMatrix(shelf, 1, 0));
    expect(front.y).toBeCloseTo(
      shelfHeights(config({ shelves: { count: 3, spacing: null, lip: 5, tilted: true } }))[1],
      3,
    );
    expect(back.y).toBeGreaterThan(front.y + 40);
  });
});

describe("drawing and templates", () => {
  it("draws the same dimensioned views every time", () => {
    const svg = displaySVG(config({ sideTop: "arrondi", base: "avec-plinthe" }), {
      title: "Présentoir de sol en carton",
      date: new Date("2026-12-12T10:00:00Z"),
    });
    expect(svg).toContain('<g id="front">');
    expect(svg).toContain(">160 cm<");
    expect(svg).toMatchSnapshot();
  });

  it("insets a face's outline for its safe zone, shape kept", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
      { x: 0, y: 50 },
    ];
    expect(inset(square, 5).map((p) => [Math.round(p.x), Math.round(p.y)])).toEqual([
      [5, 5],
      [95, 5],
      [95, 45],
      [5, 45],
    ]);
    // The arched header: every inset point stays 5 mm inside, so within the outline's box.
    const arch = faceOutlines(config()).fronton.outline;
    for (const p of inset(arch, 5)) {
      expect(p.x).toBeGreaterThan(4.9);
      expect(p.y).toBeGreaterThan(4.9);
    }
  });

  it("makes a 1:1 template with the bleed around the face", async () => {
    const outline = faceOutlines(config()).fronton.outline;
    const bytes = await faceTemplate({
      outline,
      name: "Fronton",
      subtitle: "Présentoir 160 × 45 × 35 cm",
    });
    const document = await PDFDocument.load(bytes);
    const { width } = document.getPage(0).getSize();
    // 450 mm + 2 × (3 mm bleed + 15 mm margin), in points.
    expect(width).toBeCloseTo((486 * 72) / 25.4, 1);
  });
});
