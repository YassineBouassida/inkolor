"use server";

import { updateTag } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { e164, normalizePhone, type ShopContact } from "@/lib/shop";
import { logAction } from "./audit";
import { backOfficeAction } from "./guard";
import { bt } from "./i18n";
import { parsePercent } from "@/lib/money";
import { getSetting, type OrderSettings, type QuoteTexts } from "./settings";

// Paramètres (docs/BACK-OFFICE.md), admin only. Each section saves one setting; the errors come
// back as sentences for the form.

export type SettingsResult = { ok: true } | { ok: false; errors: string[] };

async function save(key: string, value: unknown, userId: string) {
  await db
    .insert(settings)
    .values({ key, value, updatedBy: userId })
    .onDuplicateKeyUpdate({ set: { value, updatedBy: userId } });
  await logAction({
    userId,
    action: "updated",
    entityType: "setting",
    entityId: key,
    data: { key },
  });
}

const lines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

const contactInput = z.object({
  phones: z.string().max(500),
  whatsapp: z.string().max(40),
  street: z.string().max(200),
  cityFr: z.string().max(100),
  cityAr: z.string().max(100),
  postalCode: z.string().max(10),
  hoursFr: z.string().max(300),
  hoursAr: z.string().max(300),
  email: z.string().max(255),
  facebook: z.string().max(300),
  instagram: z.string().max(300),
  tiktok: z.string().max(300),
  linkedin: z.string().max(300),
});

export async function saveShopContact(raw: z.input<typeof contactInput>): Promise<SettingsResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = contactInput.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: [bt("saveFailed")] };
  const input = parsed.data;
  const errors: string[] = [];

  const phones = lines(input.phones).map((value) => {
    const phone = normalizePhone(value);
    if (!phone) errors.push(bt("settings.errors.phone", { value }));
    return phone ?? "";
  });
  if (phones.length === 0) errors.push(bt("settings.errors.phonesRequired"));
  const whatsapp = normalizePhone(input.whatsapp);
  if (!whatsapp) errors.push(bt("settings.errors.phone", { value: input.whatsapp || "—" }));
  if (!input.cityFr.trim()) {
    errors.push(bt("settings.errors.required", { field: bt("settings.contact.cityFr") }));
  }
  const email = input.email.trim();
  if (email && !z.email().safeParse(email).success) {
    errors.push(bt("settings.errors.email", { value: email }));
  }
  const social: ShopContact["social"] = {};
  for (const network of ["facebook", "instagram", "tiktok", "linkedin"] as const) {
    const url = input[network].trim();
    if (!url) continue;
    if (!z.url({ protocol: /^https$/ }).safeParse(url).success) {
      errors.push(bt("settings.errors.url", { value: url }));
    } else social[network] = url;
  }
  if (errors.length > 0) return { ok: false, errors };

  const current = await getSetting<ShopContact>("shop.contact");
  const localizedText = (fr: string, ar: string) =>
    fr.trim() ? { fr: fr.trim(), ...(ar.trim() ? { ar: ar.trim() } : {}) } : null;
  const contact: ShopContact = {
    phones: phones.filter((phone) => e164.test(phone)),
    whatsapp: whatsapp as string,
    city: localizedText(input.cityFr, input.cityAr) ?? { fr: input.cityFr.trim() },
    postalCode: input.postalCode.trim(),
    country: current?.country ?? "TN",
    street: input.street.trim() || null,
    hours: localizedText(input.hoursFr, input.hoursAr),
    email: email || null,
    social,
  };
  await save("shop.contact", contact, user.id);
  // Every public page shows these: refresh the cached site data now.
  updateTag("settings");
  return { ok: true };
}

export async function saveVatRate(percent: string): Promise<SettingsResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(percent.trim());
  const basisPoints = match
    ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
    : NaN;
  if (!Number.isInteger(basisPoints) || basisPoints > 10_000) {
    return { ok: false, errors: [bt("settings.errors.vat")] };
  }
  await save("vatRateBasisPoints", basisPoints, user.id);
  // Prices are shown TTC: the box configurator's catalogue and the product price tables.
  updateTag("configurator");
  updateTag("prices");
  return { ok: true };
}

export async function saveRecipients(text: string): Promise<SettingsResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const emails = lines(String(text).slice(0, 5000)).map((email) => email.toLowerCase());
  const wrong = emails.filter((email) => !z.email().safeParse(email).success);
  if (wrong.length > 0) {
    return { ok: false, errors: wrong.map((value) => bt("settings.errors.email", { value })) };
  }
  await save("notifications.recipients", [...new Set(emails)], user.id);
  return { ok: true };
}

const quoteInput = z.object({
  validityDays: z.string().max(5),
  delays: z.string().max(2000),
  payment: z.string().max(2000),
  conditions: z.string().max(5000),
  footer: z.string().max(1000),
});

export async function saveQuoteTexts(raw: z.input<typeof quoteInput>): Promise<SettingsResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = quoteInput.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: [bt("saveFailed")] };
  const validityDays = Number(parsed.data.validityDays);
  if (!Number.isInteger(validityDays) || validityDays < 1 || validityDays > 365) {
    return { ok: false, errors: [bt("settings.errors.validity")] };
  }
  const texts: QuoteTexts = {
    validityDays,
    delays: parsed.data.delays.trim(),
    payment: parsed.data.payment.trim(),
    conditions: parsed.data.conditions.trim(),
    footer: parsed.data.footer.trim(),
  };
  await save("quote.texts", texts, user.id);
  return { ok: true };
}

const ordersInput = z.object({
  deposit: z.string().max(20),
  transfer: z.string().max(1000),
  d17: z.string().max(500),
});

/** Checkout payment settings (P3.3): deposit percentage, bank details, D17. */
export async function saveOrderSettings(raw: z.input<typeof ordersInput>): Promise<SettingsResult> {
  const user = await backOfficeAction({ adminOnly: true });
  const parsed = ordersInput.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: [bt("saveFailed")] };
  const deposit = parsed.data.deposit.trim();
  // Empty or 0: no deposit asked for.
  const basisPoints = deposit ? parsePercent(deposit) : 0;
  if (basisPoints === null || basisPoints > 10_000) {
    return { ok: false, errors: [bt("settings.errors.deposit")] };
  }
  const value: OrderSettings = {
    depositBasisPoints: basisPoints || null,
    transfer: parsed.data.transfer.trim() || null,
    d17: parsed.data.d17.trim() || null,
  };
  await save("orders.payment", value, user.id);
  return { ok: true };
}
