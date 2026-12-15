import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { AccountSignOut } from "@/components/account/order-controls";
import { containerClass } from "@/components/home/section";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { currentCustomer, customerHistory } from "@/lib/account/access";
import { localizedPath, loginPath } from "@/lib/auth-paths";
import { localized } from "@/lib/localized";
import { formatDinars } from "@/lib/money";
import { quoteLink } from "@/lib/quotes/link";
import { canUseBackOffice } from "@/lib/roles";

// "Mon compte" (docs/PLAN.md P3.4): the customer's orders and quote requests, found by the email
// they signed in with. Never indexed.

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/compte">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Account" });
  return { title: { absolute: t("metaTitle") }, robots: { index: false, follow: false } };
}

export default function AccountPage(props: PageProps<"/[locale]/compte">) {
  return (
    <div className={cn(containerClass, "max-w-[900px] py-10 lg:py-14")}>
      <Suspense fallback={null}>
        <Account {...props} />
      </Suspense>
    </div>
  );
}

// A quote with prices the customer can open (sent, then accepted and after).
const quoteWithLines = new Set(["quote_sent", "accepted", "proof", "production", "delivered"]);

async function Account({ params }: PageProps<"/[locale]/compte">) {
  const { locale: raw } = await params;
  const locale = raw as Locale;
  await connection();
  setRequestLocale(locale);
  const user = await currentCustomer();
  if (!user) redirect(loginPath(locale, localizedPath(locale, "/compte")));
  const t = await getTranslations("Account");
  const history = await customerHistory(user);
  const date = (value: Date) =>
    new Intl.DateTimeFormat(locale === "ar" ? "ar-TN" : "fr-FR", {
      dateStyle: "medium",
      timeZone: "Africa/Tunis",
    }).format(value);
  const badge = "rounded-full bg-purple-tint px-2.5 py-0.5 text-xs font-semibold text-brand-purple";

  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{t("title")}</h1>
          <p className="mt-2 text-ink-soft">
            {t.rich("signedInAs", {
              email: user.email,
              b: (chunks) => <bdi className="font-medium break-all text-ink">{chunks}</bdi>,
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canUseBackOffice(user) && (
            <Link
              href="/admin"
              className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-white px-4 text-sm font-medium"
            >
              {t("backOffice")}
            </Link>
          )}
          <AccountSignOut />
        </div>
      </header>

      <section aria-labelledby="account-orders" className="mb-10">
        <h2 id="account-orders" className="mb-3 text-xl font-bold">
          {t("orders")}
        </h2>
        {history.orders.length === 0 ? (
          <p className="rounded-2xl border bg-white p-5 text-ink-soft">{t("noOrders")}</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-white">
            {history.orders.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/compte/commandes/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-paper"
                >
                  <span>
                    <bdi dir="ltr" className="block font-semibold text-brand-purple">
                      {order.reference}
                    </bdi>
                    <span className="block text-sm text-ink-muted">{date(order.createdAt)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className={badge}>{t(`orderStatus.${order.status}`)}</span>
                    <bdi dir="ltr" className="font-semibold">
                      {formatDinars(order.totalTtcMillimes)}
                    </bdi>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="account-quotes">
        <h2 id="account-quotes" className="mb-3 text-xl font-bold">
          {t("quotes")}
        </h2>
        {history.quotes.length === 0 ? (
          <p className="rounded-2xl border bg-white p-5 text-ink-soft">{t("noQuotes")}</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-white">
            {history.quotes.map((quote) => {
              const subject = quote.product
                ? localized(quote.product.name, locale)
                : quote.model
                  ? localized(quote.model, locale)
                  : t(`quoteSource.${quote.source}`);
              return (
                <li
                  key={quote.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <span>
                    <span className="block font-semibold">
                      <bdi dir="ltr">{quote.reference}</bdi> · <bdi>{subject}</bdi>
                    </span>
                    <span className="block text-sm text-ink-muted">{date(quote.createdAt)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className={badge}>{t(`quoteStatus.${quote.status}`)}</span>
                    {quoteWithLines.has(quote.status) && (
                      <a
                        href={quoteLink(quote.id, locale)}
                        className="text-sm font-medium text-brand-purple underline underline-offset-4"
                      >
                        {t("viewQuote")}
                      </a>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
