import { FileText } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { OrderTotals } from "@/components/cart/order-totals";
import { RemoveButton } from "@/components/cart/remove-button";
import { containerClass } from "@/components/home/section";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { localized } from "@/lib/localized";
import { formatDinars } from "@/lib/money";
import { currentCartId, loadCart } from "@/lib/orders/cart";

// The cart (docs/PLAN.md P3.3): each line with its options in plain words, its files and its
// price as the server computes it now; totals HT, VAT, TTC. Never indexed.

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/panier">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Cart" });
  return { title: { absolute: t("metaTitle") }, robots: { index: false, follow: false } };
}

export default function CartPage(props: PageProps<"/[locale]/panier">) {
  return (
    <div className={cn(containerClass, "max-w-[1100px] py-10 lg:py-14")}>
      <Suspense fallback={null}>
        <CartContent {...props} />
      </Suspense>
    </div>
  );
}

async function CartContent({ params }: PageProps<"/[locale]/panier">) {
  const { locale: raw } = await params;
  const locale = raw as Locale;
  // Per visitor: read from the cart cookie.
  await connection();
  setRequestLocale(locale);
  const t = await getTranslations("Cart");
  const cart = await loadCart(await currentCartId());
  const money = (millimes: number) => <bdi dir="ltr">{formatDinars(millimes)}</bdi>;

  if (cart.lines.length === 0) {
    return (
      <section className="rounded-2xl border bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("title")}</h1>
        <p className="mt-3 font-medium">{t("empty")}</p>
        <p className="mt-1 text-ink-soft">{t("emptyText")}</p>
        <Button asChild className="mt-6 h-12 px-6 text-base font-semibold">
          <Link href="/produits">{t("browse")}</Link>
        </Button>
      </section>
    );
  }

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold sm:text-3xl">{t("title")}</h1>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ul className="space-y-4">
          {cart.lines.map((line) => {
            const name = localized(line.name, locale);
            return (
              <li
                key={line.id}
                aria-label={name}
                className={cn(
                  "rounded-2xl border bg-white p-5",
                  line.problem && "border-amber-300 bg-amber-50/40",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/produits/${line.slug}`}
                      className="text-lg font-semibold text-brand-purple hover:underline"
                    >
                      {name}
                    </Link>
                    <p className="text-sm text-ink-muted">
                      {t("quantity", { count: line.quantity })}
                    </p>
                  </div>
                  {line.price && (
                    <div className="text-end">
                      <p className="text-lg font-bold">{money(line.price.totalTtc)}</p>
                      <p className="text-xs text-ink-muted">
                        {t.rich("unitPrice", {
                          amount: formatDinars(line.price.unitTtc),
                          price: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
                        })}
                      </p>
                    </div>
                  )}
                </div>
                {line.summary[locale].length > 0 && (
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                    {line.summary[locale].map((row) => (
                      <div key={row.key} className="contents">
                        <dt className="text-ink-muted">{row.label}</dt>
                        <dd className="font-medium wrap-break-word">
                          <bdi>{row.value}</bdi>
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {line.files.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2 text-sm" aria-label={t("files")}>
                    {line.files.map((file) => (
                      <li
                        key={file.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-paper px-2.5 py-1"
                      >
                        <FileText className="size-4 text-ink-muted" aria-hidden />
                        <bdi>{file.name}</bdi>
                      </li>
                    ))}
                  </ul>
                )}
                {line.reorderOf && (
                  <p className="mt-3 text-sm text-ink-soft">
                    {t.rich("reorderOf", {
                      reference: line.reorderOf,
                      ref: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
                    })}
                  </p>
                )}
                {line.problem && (
                  <p className="mt-3 text-sm font-medium text-amber-900" role="note">
                    {t(`problems.${line.problem}`)}{" "}
                    {line.problem !== "unavailable" && (
                      <Link
                        href={`/produits/${line.slug}`}
                        className="text-brand-purple underline underline-offset-2"
                      >
                        {line.problem === "quote" ? t("requestQuote") : t("configure")}
                      </Link>
                    )}
                  </p>
                )}
                <div className="mt-3 flex justify-end border-t pt-2">
                  <RemoveButton id={line.id} name={name} />
                </div>
              </li>
            );
          })}
        </ul>
        <aside className="h-fit space-y-4 rounded-2xl border bg-white p-5 lg:sticky lg:top-28">
          <h2 className="text-lg font-semibold">{t("summaryTitle")}</h2>
          <OrderTotals totals={cart.totals} vatBasisPoints={cart.vatBasisPoints} />
          {cart.ready ? (
            <Button asChild className="h-12 w-full text-base font-semibold">
              <Link href="/commande">{t("checkout")}</Link>
            </Button>
          ) : (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {t("fixFirst")}
            </p>
          )}
          <Link
            href="/produits"
            className="block text-center text-sm font-medium text-brand-purple underline underline-offset-4"
          >
            {t("continue")}
          </Link>
        </aside>
      </div>
    </>
  );
}
