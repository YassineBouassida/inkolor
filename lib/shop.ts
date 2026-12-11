import type { Localized } from "../db/schema.ts";

/** The shop's contact details, stored in settings under `shop.contact` (seed/shop.json). */
export type ShopContact = {
  phones: string[];
  whatsapp: string;
  city: Localized;
  postalCode: string;
  country: string;
  street: string | null;
  hours: Localized | null;
  email: string | null;
  social: Partial<Record<"facebook" | "instagram" | "tiktok" | "linkedin", string>>;
};

export const e164 = /^\+[1-9]\d{6,14}$/;

/**
 * A phone number typed by a customer, in E.164, or null when it isn't one. Eight digits are a
 * Tunisian number ("22 500 930" → "+21622500930"); "00" stands for "+".
 */
export function normalizePhone(input: string) {
  let phone = input.replace(/[\s.\-()/]/g, "");
  if (phone.startsWith("00")) phone = `+${phone.slice(2)}`;
  if (/^\d{8}$/.test(phone)) phone = `+216${phone}`;
  if (/^216\d{8}$/.test(phone)) phone = `+${phone}`;
  if (phone.startsWith("+216") && phone.length !== 12) return null;
  return e164.test(phone) ? phone : null;
}

/** "+21622500930" → "22 500 930" (Tunisian numbers); other numbers are shown as stored. */
export function formatPhone(phone: string) {
  const match = /^\+216(\d{2})(\d{3})(\d{3})$/.exec(phone);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : phone;
}

/**
 * formatPhone wrapped in Unicode isolates (LRI … PDI), for a number inside an Arabic sentence:
 * without them the right-to-left text shows the groups backwards ("930 500 22").
 */
export function phoneInText(phone: string) {
  return `⁦${formatPhone(phone)}⁩`;
}

export function telHref(phone: string) {
  return `tel:${phone}`;
}

/** Click-to-chat link (no WhatsApp API), optionally with a prefilled message. */
export function whatsappHref(phone: string, text?: string) {
  const url = `https://wa.me/${phone.replace(/^\+/, "")}`;
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}
