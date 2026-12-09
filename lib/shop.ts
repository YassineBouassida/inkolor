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

/** "+21622500930" → "22 500 930" (Tunisian numbers); other numbers are shown as stored. */
export function formatPhone(phone: string) {
  const match = /^\+216(\d{2})(\d{3})(\d{3})$/.exec(phone);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : phone;
}

export function telHref(phone: string) {
  return `tel:${phone}`;
}

/** Click-to-chat link (no WhatsApp API), optionally with a prefilled message. */
export function whatsappHref(phone: string, text?: string) {
  const url = `https://wa.me/${phone.replace(/^\+/, "")}`;
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}
