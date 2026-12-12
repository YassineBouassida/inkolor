import { createTranslator } from "next-intl";
import messages from "@/messages/back-office.fr.json";

// The back office is in French only (docs/BACK-OFFICE.md: "plain French labels"), so its text
// lives in messages/back-office.fr.json, read here instead of through the site's locales: public
// pages never load it. Works in server and client components.

export const bt = createTranslator({ locale: "fr", messages });

const tunis = "Africa/Tunis";

export function formatDate(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: tunis }).format(date);
}

export function formatDateTime(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: tunis,
  }).format(date);
}
