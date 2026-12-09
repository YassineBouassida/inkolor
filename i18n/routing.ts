import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["fr", "ar"],
  defaultLocale: "fr",
  // French at `/`, Arabic at `/ar`.
  localePrefix: "as-needed",
  // Always start in French; visitors switch to Arabic themselves, so no cookie is needed.
  localeDetection: false,
  localeCookie: false,
});

export type Locale = (typeof routing.locales)[number];

export const localeDirection: Record<Locale, "ltr" | "rtl"> = { fr: "ltr", ar: "rtl" };
