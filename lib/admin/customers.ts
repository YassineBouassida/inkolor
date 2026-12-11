import { desc } from "drizzle-orm";
import { db } from "@/db";
import { quoteRequests } from "@/db/schema";
import { formatPhone, normalizePhone } from "@/lib/shop";

// Clients (docs/BACK-OFFICE.md): built from the quote requests, one per phone number (stored in
// E.164, so "22 500 930" and "+216 22500930" are the same person). The latest request gives the
// name and company. Read in memory: fine for a shop's volume; a customers table comes with
// accounts (Phase 3).

export type Customer = {
  /** E.164, also the customer's key (without "+" in URLs). */
  phone: string;
  name: string;
  company: string | null;
  emails: string[];
  otherNames: string[];
  requests: number;
  lastRequestAt: Date;
};

export async function allCustomers() {
  const rows = await db
    .select({
      phone: quoteRequests.phone,
      name: quoteRequests.name,
      company: quoteRequests.company,
      email: quoteRequests.email,
      createdAt: quoteRequests.createdAt,
    })
    .from(quoteRequests)
    .orderBy(desc(quoteRequests.createdAt), desc(quoteRequests.id));

  const byPhone = new Map<string, Customer>();
  for (const row of rows) {
    const current = byPhone.get(row.phone);
    if (!current) {
      byPhone.set(row.phone, {
        phone: row.phone,
        name: row.name,
        company: row.company,
        emails: row.email ? [row.email] : [],
        otherNames: [],
        requests: 1,
        lastRequestAt: row.createdAt,
      });
      continue;
    }
    current.requests++;
    if (!current.company && row.company) current.company = row.company;
    if (row.email && !current.emails.includes(row.email)) current.emails.push(row.email);
    if (row.name !== current.name && !current.otherNames.includes(row.name)) {
      current.otherNames.push(row.name);
    }
  }
  return [...byPhone.values()];
}

export function searchCustomers(customers: Customer[], query: string | undefined) {
  const text = query?.trim().toLowerCase();
  if (!text) return customers;
  const phone = normalizePhone(text);
  const digits = text.replace(/\D/g, "");
  return customers.filter(
    (customer) =>
      customer.name.toLowerCase().includes(text) ||
      customer.otherNames.some((name) => name.toLowerCase().includes(text)) ||
      customer.company?.toLowerCase().includes(text) ||
      customer.emails.some((email) => email.toLowerCase().includes(text)) ||
      (phone ? customer.phone === phone : digits.length >= 4 && customer.phone.includes(digits)),
  );
}

/** "21622500930" (from a URL) → the customer, or null. */
export async function customerByKey(key: string) {
  if (!/^\d{7,15}$/.test(key)) return null;
  return (await allCustomers()).find((customer) => customer.phone === `+${key}`) ?? null;
}

/** CSV for Excel (French): ";" separated, BOM so accents open right. */
export function customersCsv(customers: Customer[]) {
  const cell = (value: string | number | null) => {
    let text = value === null ? "" : String(value);
    // A cell starting like a formula would run in Excel (names come from visitors).
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[";\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const day = (date: Date) => date.toISOString().slice(0, 10);
  const lines = [
    ["Nom", "Société", "Téléphone", "E-mail", "Demandes", "Dernière demande"].join(";"),
    ...customers.map((customer) =>
      [
        customer.name,
        customer.company,
        formatPhone(customer.phone),
        customer.emails.join(", "),
        customer.requests,
        day(customer.lastRequestAt),
      ]
        .map(cell)
        .join(";"),
    ),
  ];
  return `﻿${lines.join("\r\n")}\r\n`;
}
