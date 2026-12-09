import { describe, expect, it } from "vitest";
import { localizedRoute, routeSlug, screenshotPlan } from "./screens-plan";

describe("screens plan", () => {
  it("names files after the route", () => {
    expect(routeSlug("/")).toBe("home");
    expect(routeSlug("/admin/devis/")).toBe("admin-devis");
    expect(routeSlug("/produits?x=1")).toBe("produits-x-1");
  });

  it("puts Arabic under /ar and French without prefix", () => {
    expect(localizedRoute("/", "fr")).toBe("/");
    expect(localizedRoute("/", "ar")).toBe("/ar");
    expect(localizedRoute("connexion", "ar")).toBe("/ar/connexion");
  });

  it("takes each route at both widths in both languages", () => {
    const plan = screenshotPlan(["/connexion"], "http://localhost:3000");
    expect(plan.map((s) => [s.url, s.file])).toEqual([
      ["http://localhost:3000/connexion", ".screens/connexion-fr-1440.png"],
      ["http://localhost:3000/connexion", ".screens/connexion-fr-390.png"],
      ["http://localhost:3000/ar/connexion", ".screens/connexion-ar-1440.png"],
      ["http://localhost:3000/ar/connexion", ".screens/connexion-ar-390.png"],
    ]);
  });
});
