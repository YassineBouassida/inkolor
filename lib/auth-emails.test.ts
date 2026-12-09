import { describe, expect, it } from "vitest";
import { magicLinkEmail } from "./auth-emails";

const url = "https://inkolors.tn/api/auth/magic-link/verify?token=abc&callbackURL=%2Fadmin";

describe("magicLinkEmail", () => {
  it("writes the French email with the link and its lifetime", () => {
    const email = magicLinkEmail({ to: "a@b.tn", name: "Sami", url, locale: "fr" });
    expect(email.subject).toBe("Votre lien de connexion Ink'olors");
    expect(email.text).toContain("Bonjour Sami,");
    expect(email.text).toContain(url);
    expect(email.text).toContain("5 minutes");
    expect(email.html).toContain('dir="ltr"');
    expect(email.html).toContain(`href="${url.replaceAll("&", "&amp;")}"`);
  });

  it("writes the Arabic email right to left", () => {
    const email = magicLinkEmail({ to: "a@b.tn", name: "سامي", url, locale: "ar" });
    expect(email.html).toContain('lang="ar" dir="rtl"');
    expect(email.text).toContain("سامي");
  });

  it("escapes the name in the HTML", () => {
    const email = magicLinkEmail({ to: "a@b.tn", name: "<script>", url, locale: "fr" });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
  });
});
