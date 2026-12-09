import { describe, expect, it } from "vitest";
import { backOfficeLocale, loginPath, safeNextPath } from "./auth-paths";

describe("backOfficeLocale", () => {
  it("matches the back office in every locale", () => {
    expect(backOfficeLocale("/admin")).toBe("fr");
    expect(backOfficeLocale("/admin/devis/12")).toBe("fr");
    expect(backOfficeLocale("/fr/admin")).toBe("fr");
    expect(backOfficeLocale("/ar/admin/")).toBe("ar");
  });

  it("ignores other pages, including look-alikes", () => {
    for (const path of ["/", "/connexion", "/administration", "/produits/admin", "/en/admin"]) {
      expect(backOfficeLocale(path)).toBeNull();
    }
  });
});

describe("loginPath", () => {
  it("uses the canonical URL of each locale and keeps where to go next", () => {
    expect(loginPath("fr")).toBe("/connexion");
    expect(loginPath("ar", "/ar/admin")).toBe("/ar/connexion?next=%2Far%2Fadmin");
  });
});

describe("safeNextPath", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/admin/devis?statut=new", "/admin")).toBe("/admin/devis?statut=new");
  });

  it("refuses anything that could leave the site", () => {
    for (const next of [null, "", "https://evil.example", "//evil.example", "/\\evil.example"]) {
      expect(safeNextPath(next, "/admin")).toBe("/admin");
    }
  });
});
