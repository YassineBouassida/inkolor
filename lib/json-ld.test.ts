import { describe, expect, it } from "vitest";
import { jsonLdScript, localBusinessJsonLd } from "./json-ld";
import type { ShopContact } from "./shop";

const contact: ShopContact = {
  phones: ["+21622500930", "+21624909906"],
  whatsapp: "+21622500930",
  city: { fr: "Sfax", ar: "صفاقس" },
  postalCode: "3081",
  country: "TN",
  street: null,
  hours: null,
  email: null,
  social: {},
};

describe("localBusinessJsonLd", () => {
  it("describes the shop with what is known, nothing invented", () => {
    const data = localBusinessJsonLd({
      contact,
      siteUrl: "https://inkolors.tn",
      description: "Imprimerie",
      images: ["/portfolio/stickers-ronds-dorure.jpg"],
    });
    expect(data["@type"]).toBe("LocalBusiness");
    expect(data.telephone).toEqual(["+21622500930", "+21624909906"]);
    expect(data.address).toEqual({
      "@type": "PostalAddress",
      addressLocality: "Sfax",
      postalCode: "3081",
      addressCountry: "TN",
    });
    expect(data.image).toEqual(["https://inkolors.tn/portfolio/stickers-ronds-dorure.jpg"]);
    expect(data).not.toHaveProperty("email");
  });
});

describe("jsonLdScript", () => {
  it("can't close the script tag", () => {
    expect(jsonLdScript({ name: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });
});
