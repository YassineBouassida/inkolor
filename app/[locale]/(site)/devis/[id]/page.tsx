import { Download } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { containerClass } from "@/components/home/section";
import { AcceptQuote } from "@/components/quote/accept-quote";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { orders, quoteLines, quoteRequests } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import { latestQuotePdf } from "@/lib/admin/quote-pdf";
import { vatBasisPoints } from "@/lib/admin/settings";
import { formatDinars, quoteTotals } from "@/lib/money";
import { verifyQuoteLink } from "@/lib/quotes/link";
import { whatsappHref } from "@/lib/shop";
import { getSiteData } from "@/lib/site-data";
import { signedFileUrl } from "@/lib/storage";

// The customer's quote (link in the "Votre devis" email): lines, totals, the PDF and
// "Accepter le devis", then "Passer commande". Only through the signed link; never indexed.

// No quote is known at build time, but the site header (usePathname) needs a prerendered shell:
// one placeholder id gives Next that shell. "0" is never a valid link.
export function generateStaticParams() {
  return [{ id: "0" }];
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/devis/[id]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "QuoteLink" });
  return { title: { absolute: t("metaTitle") }, robots: { index: false, follow: false } };
}

export default function QuoteLinkPage(props: PageProps<"/[locale]/devis/[id]">) {
  return (
    <div className={cn(containerClass, "max-w-[860px] py-10 lg:py-14")}>
      <Suspense fallback={null}>
        <QuoteLink {...props} />
      </Suspense>
    </div>
  );
}

async function QuoteLink({ params, searchParams }: PageProps<"/[locale]/devis/[id]">) {
  const [{ locale, id }, query] = await Promise.all([params, searchParams]);
  // Rendered per request: the link's expiry is checked against the current time.
  await connection();
  setRequestLocale(locale as Locale);
  const t = await getTranslations("QuoteLink");
  const text = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value[0] : value) ?? "";
  const expires = text(query.expires);
  const signature = text(query.signature);
  const valid = /^\d+$/.test(id) && verifyQuoteLink(id, { expires, signature });
  const [quote] = valid
    ? await db
        .select()
        .from(quoteRequests)
        .where(eq(quoteRequests.id, Number(id)))
    : [];

  if (!quote) {
    return (
      <div className="rounded-2xl border bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-bold">{t("invalidTitle")}</h1>
        <p className="mt-3 text-ink-soft">{t("invalidText")}</p>
      </div>
    );
  }

  const [lines, vat, pdf, { contact }, [order]] = await Promise.all([
    db
      .select()
      .from(quoteLines)
      .where(eq(quoteLines.quoteRequestId, quote.id))
      .orderBy(asc(quoteLines.position)),
    vatBasisPoints(),
    latestQuotePdf(quote.id),
    getSiteData(),
    db
      .select({ reference: orders.reference })
      .from(orders)
      .where(eq(orders.quoteRequestId, quote.id)),
  ]);
  const totals = quoteTotals(lines, vat);
  const money = (millimes: number) => <bdi dir="ltr">{formatDinars(millimes)}</bdi>;

  return (
    <article className="space-y-6 rounded-2xl border bg-white p-6 sm:p-8">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">
          {t.rich("title", {
            reference: quote.reference,
          })}
        </h1>
        <p className="mt-2 text-ink-soft">{t("intro", { name: quote.name })}</p>
      </header>

      {lines.length === 0 ? (
        <p className="text-ink-muted">{t("noLines")}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b text-ink-muted">
                  <th className="py-2 pe-3 text-start font-medium">{t("designation")}</th>
                  <th className="py-2 pe-3 text-end font-medium">{t("quantity")}</th>
                  <th className="py-2 pe-3 text-end font-medium">{t("unitPrice")}</th>
                  <th className="py-2 text-end font-medium">{t("total")}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.id} className="border-b last:border-0">
                    <td className="py-2.5 pe-3">{line.designation}</td>
                    <td className="py-2.5 pe-3 text-end">{line.quantity}</td>
                    <td className="py-2.5 pe-3 text-end whitespace-nowrap">
                      {money(line.unitPriceMillimes)}
                    </td>
                    <td className="py-2.5 text-end whitespace-nowrap">
                      {money(line.quantity * line.unitPriceMillimes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="ms-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-[15px]">
            <dt className="text-ink-muted">{t("totalHt")}</dt>
            <dd className="text-end">{money(totals.ht)}</dd>
            <dt className="text-ink-muted">{t("vat", { rate: vat / 100 })}</dt>
            <dd className="text-end">{money(totals.vat)}</dd>
            <dt className="font-semibold">{t("totalTtc")}</dt>
            <dd className="text-end text-lg font-bold text-brand-purple">{money(totals.ttc)}</dd>
          </dl>
        </>
      )}

      <div className="flex flex-wrap gap-3">
        {pdf && (
          <Button asChild variant="outline" className="h-11 px-5">
            <a href={signedFileUrl(pdf.id, { inline: true })}>
              <Download className="size-4" aria-hidden />
              {t("download")}
            </a>
          </Button>
        )}
        <Button asChild variant="ghost" className="h-11 px-4 text-brand-purple underline">
          <a href={whatsappHref(contact.whatsapp, quote.reference)}>{t("whatsapp")}</a>
        </Button>
      </div>

      {(quote.status === "quote_sent" || quote.status === "accepted") && lines.length > 0 && (
        <AcceptQuote
          id={quote.id}
          expires={expires}
          signature={signature}
          accepted={quote.status === "accepted"}
          orderHref={`/commande?${new URLSearchParams({ devis: String(quote.id), expires, signature })}`}
          orderReference={order?.reference ?? null}
        />
      )}
    </article>
  );
}
