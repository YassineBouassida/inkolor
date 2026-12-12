import { createTranslator } from "next-intl";
import type { Locale } from "@/i18n/routing";
import ar from "@/messages/ar.json";
import fr from "@/messages/fr.json";
import type { SummaryWords } from "../forms/summary";

// The words configurationSummary() needs, outside React (server actions, emails, back office).

const messages = { fr, ar };

export function summaryWords(locale: Locale): SummaryWords {
  const t = createTranslator({ locale, messages: messages[locale] });
  return {
    yes: t("Product.words.yes"),
    no: t("Product.words.no"),
    files: (count) => t("Product.words.files", { count }),
    units: {
      mm: t("ProductForm.units.mm"),
      cm: t("ProductForm.units.cm"),
      pieces: t("ProductForm.units.pieces"),
    },
  };
}
