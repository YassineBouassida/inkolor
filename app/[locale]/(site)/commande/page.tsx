import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { CheckoutForm, type CheckoutSummary } from "@/components/checkout/checkout-form";
import { containerClass } from "@/components/home/section";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { orderSettings } from "@/lib/admin/settings";
import { localized } from "@/lib/localized";
import { depositOf, orderTotals } from "@/lib/orders/checkout";
import { cartLines, quoteOrderLines, type OrderSource } from "@/lib/orders/sources";
import { formatPhone } from "@/lib/shop";

// "Passer commande" (docs/PLAN.md P3.3): the cart's lines, or an accepted quote's through its
// signed link (/commande?devis=<id>&expires=…&signature=…). Never indexed.

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/commande">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Checkout" });
  return { title: { absolute: t("metaTitle") }, robots: { index: false, follow: false } };
}

export default function CheckoutPage(props: PageProps<"/[locale]/commande">) {
  return (
    <div className={cn(containerClass, "max-w-[1100px] py-10 lg:py-14")}>
      <Suspense fallback={null}>
        <Checkout {...props} />
      </Suspense>
    </div>
  );
}

async function Checkout({ params, searchParams }: PageProps<"/[locale]/commande">) {
  const [{ locale: raw }, query] = await Promise.all([params, searchParams]);
  const locale = raw as Locale;
  // Per visitor: the cart cookie, or a link checked against the current time.
  await connection();
  setRequestLocale(locale);
  const t = await getTranslations("Checkout");
  const text = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value[0] : value) ?? "";

  const quoteId = text(query.devis);
  const source: OrderSource = quoteId
    ? {
        kind: "quote",
        id: /^\d+$/.test(quoteId) ? Number(quoteId) : NaN,
        expires: text(query.expires),
        signature: text(query.signature),
      }
    : { kind: "cart" };
  const [lines, settings] = await Promise.all([
    source.kind === "quote" ? quoteOrderLines(source) : cartLines(),
    orderSettings(),
  ]);

  if (typeof lines === "string") {
    const key = source.kind === "quote" ? "quoteUnavailable" : lines;
    return (
      <section className="rounded-2xl border bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-bold">{t(`blocked.${key}.title`)}</h1>
        <p className="mt-3 text-ink-soft">{t(`blocked.${key}.text`)}</p>
        <Button asChild className="mt-6 h-12 px-6 text-base font-semibold">
          <Link href={source.kind === "quote" || lines === "empty" ? "/produits" : "/panier"}>
            {source.kind === "quote" || lines === "empty" ? t("browse") : t("backToCart")}
          </Link>
        </Button>
      </section>
    );
  }

  const totals = orderTotals(
    lines.items.map((item) => ({ totalHt: item.totalHtMillimes })),
    lines.vatBasisPoints,
    lines.vatOn,
  );
  const deposit = depositOf(totals.ttc, settings.depositBasisPoints);
  const summary: CheckoutSummary = {
    lines: lines.items.map((item, index) => {
      const name = (item.config as { name?: { fr: string; ar?: string } } | null)?.name;
      return {
        key: String(index),
        name: name ? localized(name, locale) : item.designation,
        summary: item.summary[locale],
        quantity: item.quantity,
        total:
          lines.vatOn === "lines"
            ? orderTotals([{ totalHt: item.totalHtMillimes }], lines.vatBasisPoints, "lines").ttc
            : item.totalHtMillimes,
      };
    }),
    linesAre: lines.vatOn === "lines" ? "ttc" : "ht",
    totals,
    vatBasisPoints: lines.vatBasisPoints,
    deposit,
    depositBasisPoints: deposit === null ? null : settings.depositBasisPoints,
  };
  const { quote } = lines;

  return (
    <CheckoutForm
      header={
        <div className="mb-6">
          <h1 id="checkout-title" className="text-2xl font-bold sm:text-3xl">
            {t("title")}
          </h1>
          {quote && (
            <p className="mt-2 text-ink-soft">
              {t.rich("fromQuote", {
                reference: quote.reference,
                ref: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
              })}
            </p>
          )}
        </div>
      }
      source={source}
      summary={summary}
      payment={{ transfer: settings.transfer, d17: settings.d17 }}
      defaults={
        quote
          ? {
              name: quote.name,
              phone: formatPhone(quote.phone),
              email: quote.email ?? "",
              company: quote.company ?? "",
            }
          : undefined
      }
    />
  );
}
