import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { quotePdf } from "@/lib/quotes/pdf";
import { formatPhone } from "@/lib/shop";
import { getSiteData } from "@/lib/site-data";
import { storageKeyFor, writeBytes } from "@/lib/storage";
import { getQuote } from "./quotes";
import { quoteTexts, vatBasisPoints } from "./settings";

// Builds a request's quote PDF and keeps it in private storage, attached to the request
// (purpose "quote_pdf"): each generation is a new file, so what was sent stays as it was.

async function logo() {
  try {
    return new Uint8Array(
      await readFile(
        /*turbopackIgnore: true*/ path.join(process.cwd(), "public/brand/logo-inkolors-light.jpg"),
      ),
    );
  } catch {
    return undefined;
  }
}

export async function generateQuotePdf(quoteId: number, userId: string) {
  const quote = await getQuote(quoteId);
  if (!quote) return null;
  const [{ contact }, texts, vat, logoBytes] = await Promise.all([
    getSiteData(),
    quoteTexts(),
    vatBasisPoints(),
    logo(),
  ]);
  const bytes = await quotePdf({
    reference: quote.reference,
    date: new Date(),
    validityDays: texts.validityDays,
    customer: {
      name: quote.name,
      company: quote.company,
      phone: formatPhone(quote.phone),
      email: quote.email,
    },
    subject: quote.subject,
    lines: quote.lines,
    vatBasisPoints: vat,
    shop: { phones: contact.phones.map(formatPhone), city: contact.city.fr, email: contact.email },
    texts,
    logo: logoBytes,
  });

  const id = crypto.randomUUID();
  const name = `Devis-${quote.reference}.pdf`;
  const storageKey = storageKeyFor(id, name);
  await writeBytes(storageKey, bytes);
  await db.insert(uploads).values({
    id,
    storageKey,
    originalName: name,
    mimeType: "application/pdf",
    sizeBytes: bytes.length,
    purpose: "quote_pdf",
    status: "uploaded",
    ownerId: userId,
    quoteRequestId: quoteId,
  });
  return { id, bytes };
}

/** The last quote PDF of a request, or null. */
export async function latestQuotePdf(quoteId: number) {
  const [row] = await db
    .select({ id: uploads.id, storageKey: uploads.storageKey, createdAt: uploads.createdAt })
    .from(uploads)
    .where(and(eq(uploads.quoteRequestId, quoteId), eq(uploads.purpose, "quote_pdf")))
    .orderBy(desc(uploads.createdAt))
    .limit(1);
  return row ?? null;
}
