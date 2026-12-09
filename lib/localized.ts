import type { Localized } from "@/db/schema";

/** Text from the database or seed in the page's language, falling back to French. */
export function localized(value: Localized, locale: string) {
  return (locale === "ar" && value.ar) || value.fr;
}
