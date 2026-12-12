import { describe, expect, it } from "vitest";
import {
  isPublicItem,
  pickHeroItems,
  previewAllPortfolio,
  trustedClients,
} from "./portfolio-rules";

describe("isPublicItem", () => {
  it("shows only approved, non-archived work", () => {
    expect(isPublicItem({ clientApproved: true, archived: false })).toBe(true);
    expect(isPublicItem({ clientApproved: false, archived: false })).toBe(false);
    expect(isPublicItem({ clientApproved: true, archived: true })).toBe(false);
  });

  it("previews unapproved work only when asked, never archived work", () => {
    expect(isPublicItem({ clientApproved: false, archived: false }, true)).toBe(true);
    expect(isPublicItem({ clientApproved: false, archived: true }, true)).toBe(false);
  });
});

describe("previewAllPortfolio", () => {
  it("works in development only", () => {
    expect(previewAllPortfolio({ NODE_ENV: "development", PORTFOLIO_PREVIEW_ALL: "1" })).toBe(true);
    expect(previewAllPortfolio({ NODE_ENV: "production", PORTFOLIO_PREVIEW_ALL: "1" })).toBe(false);
    expect(previewAllPortfolio({ NODE_ENV: "development" })).toBe(false);
  });
});

describe("pickHeroItems", () => {
  const item = (file: string, featured = false) => ({
    file: `/media/portfolio/${file}.jpg`,
    featured,
  });

  it("uses the mockup's photos when they are public", () => {
    const items = [
      item("autre", true),
      item("stickers-ronds-dorure"),
      item("covering-vehicule-utilitaire"),
      item("packaging-etui-huile-olive"),
    ];
    expect(pickHeroItems(items).map((i) => i.file)).toEqual([
      "/media/portfolio/packaging-etui-huile-olive.jpg",
      "/media/portfolio/covering-vehicule-utilitaire.jpg",
      "/media/portfolio/stickers-ronds-dorure.jpg",
    ]);
  });

  it("fills the gaps with other public work, featured first", () => {
    const items = [item("atelier"), item("kiosque", true), item("stickers-ronds-dorure")];
    expect(pickHeroItems(items).map((i) => i.file)).toEqual([
      "/media/portfolio/stickers-ronds-dorure.jpg",
      "/media/portfolio/kiosque.jpg",
      "/media/portfolio/atelier.jpg",
    ]);
  });
});

describe("trustedClients", () => {
  it("lists each client once and leaves out the shop itself", () => {
    expect(
      trustedClients([
        { client: "Jufré" },
        { client: "INK'OLORS" },
        { client: null },
        { client: "Jufré" },
        { client: "Damascino" },
      ]),
    ).toEqual(["Jufré", "Damascino"]);
  });
});
