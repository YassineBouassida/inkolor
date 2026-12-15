import { ArrowLeft, Download } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asc, desc, eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import {
  OrderFiles,
  PaymentProofButton,
  ProofDecision,
  ReorderButton,
} from "@/components/account/order-controls";
import { OrderTotals } from "@/components/cart/order-totals";
import { containerClass } from "@/components/home/section";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { orderItems, orderProofs, uploads } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { accessibleOrder, currentCustomer } from "@/lib/account/access";
import { filesOpen } from "@/lib/account/rules";
import { orderSettings } from "@/lib/admin/settings";
import { localizedPath, loginPath } from "@/lib/auth-paths";
import { localized } from "@/lib/localized";
import { formatDinars } from "@/lib/money";
import { orderTotals } from "@/lib/orders/checkout";
import { whatsappHref } from "@/lib/shop";
import { getSiteData } from "@/lib/site-data";
import { signedFileUrl } from "@/lib/storage";

// One order, for its customer (docs/PLAN.md P3.4): signed in, or through the signed link of its
// emails. The BAT to approve or correct, the files (sent or replaced until the BAT is approved),
// the lines and totals, payment (and its proof), pickup or delivery, "Commander à nouveau".

// Like /devis/[id]: one placeholder id gives Next the prerendered shell; "0" is never an order.
export function generateStaticParams() {
  return [{ id: "0" }];
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/compte/commandes/[id]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Account" });
  return { title: { absolute: t("orderMetaTitle") }, robots: { index: false, follow: false } };
}

export default function OrderPage(props: PageProps<"/[locale]/compte/commandes/[id]">) {
  return (
    <div className={cn(containerClass, "max-w-[1000px] py-10 lg:py-14")}>
      <Suspense fallback={null}>
        <Order {...props} />
      </Suspense>
    </div>
  );
}

async function Order({ params, searchParams }: PageProps<"/[locale]/compte/commandes/[id]">) {
  const [{ locale: raw, id: rawId }, query] = await Promise.all([params, searchParams]);
  const locale = raw as Locale;
  await connection();
  setRequestLocale(locale);
  const t = await getTranslations("Account");
  const text = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value[0] : value) ?? "";
  const access = { expires: text(query.expires), signature: text(query.signature) };
  const id = /^\d+$/.test(rawId) ? Number(rawId) : 0;
  const order = await accessibleOrder(id, access);

  if (!order) {
    // Not signed in and no link: log in first, then come back here.
    if (!access.signature && !(await currentCustomer())) {
      redirect(loginPath(locale, localizedPath(locale, `/compte/commandes/${rawId}`)));
    }
    return (
      <section className="rounded-2xl border bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-bold">{t("notFound.title")}</h1>
        <p className="mt-3 text-ink-soft">{t("notFound.text")}</p>
      </section>
    );
  }

  const [items, files, proofs, settings, { contact }, signedIn] = await Promise.all([
    db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.position)),
    db
      .select({
        id: uploads.id,
        name: uploads.originalName,
        purpose: uploads.purpose,
        replacedAt: uploads.replacedAt,
      })
      .from(uploads)
      .where(eq(uploads.orderId, order.id))
      .orderBy(asc(uploads.createdAt)),
    db
      .select()
      .from(orderProofs)
      .where(eq(orderProofs.orderId, order.id))
      .orderBy(desc(orderProofs.version)),
    orderSettings(),
    getSiteData(),
    currentCustomer(),
  ]);
  const proof = proofs[0];
  const proofUpload = proof && files.find((file) => file.id === proof.uploadId);
  const fromQuote = items.some((item) => typeof item.config?.quote === "string");
  const reorderOf = items.find((item) => typeof item.config?.reorderOf === "string")?.config
    ?.reorderOf as string | undefined;
  const lineTotal = (totalHt: number) =>
    fromQuote ? totalHt : orderTotals([{ totalHt }], order.vatBasisPoints, "lines").ttc;
  const money = (millimes: number) => <bdi dir="ltr">{formatDinars(millimes)}</bdi>;
  const date = (value: Date) =>
    new Intl.DateTimeFormat(locale === "ar" ? "ar-TN" : "fr-FR", {
      dateStyle: "long",
      timeZone: "Africa/Tunis",
    }).format(value);
  const paymentText =
    order.paymentMethod === "cash"
      ? null
      : ((order.paymentMethod === "transfer" ? settings.transfer : settings.d17) ??
        t("payment.toConfirm"));
  const card = "rounded-2xl border bg-white p-5 sm:p-6";

  return (
    <>
      {signedIn && (
        <p className="mb-3">
          <Link
            href="/compte"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-purple"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {t("back")}
          </Link>
        </p>
      )}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">
            {t.rich("orderTitle", {
              reference: order.reference,
              ref: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
            })}
          </h1>
          <p className="mt-1 text-ink-soft">{t("placedOn", { date: date(order.createdAt) })}</p>
        </div>
        <span
          className="rounded-full bg-purple-tint px-3 py-1 text-sm font-semibold text-brand-purple"
          data-testid="order-status"
        >
          {t(`orderStatus.${order.status}`)}
        </span>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section aria-labelledby="order-proof" className={card}>
            <h2 id="order-proof" className="mb-2 text-lg font-bold">
              {t("proof.title")}
            </h2>
            {!proof ? (
              <p className="text-ink-soft">{t("proof.waiting")}</p>
            ) : (
              <div className="space-y-3">
                <p className="flex flex-wrap items-center gap-3">
                  <span className="font-medium">
                    {t("proof.version", { version: proof.version })}
                  </span>
                  {proofUpload && (
                    <Button asChild variant="outline" className="h-10 px-4">
                      <a href={signedFileUrl(proofUpload.id, { inline: true })}>
                        <Download className="size-4" aria-hidden />
                        {t("proof.open")}
                      </a>
                    </Button>
                  )}
                </p>
                {proof.note && (
                  <p className="rounded-lg bg-paper px-4 py-3 text-sm">
                    <span className="font-semibold">{t("proof.note")}</span> <bdi>{proof.note}</bdi>
                  </p>
                )}
                {proof.status === "pending" && order.status === "proof_sent" ? (
                  <ProofDecision orderId={order.id} proofId={proof.id} access={access} />
                ) : proof.status === "approved" ? (
                  <p
                    role="status"
                    className="rounded-lg bg-emerald-50 px-4 py-3 font-medium text-emerald-800"
                  >
                    {t("proof.approved", { date: date(proof.decidedAt ?? proof.createdAt) })}
                  </p>
                ) : proof.status === "rejected" ? (
                  <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-amber-900">
                    {t("proof.rejected")}
                    {proof.comment && (
                      <span className="mt-1 block text-sm">
                        <bdi>« {proof.comment} »</bdi>
                      </span>
                    )}
                  </p>
                ) : null}
              </div>
            )}
          </section>

          <section aria-labelledby="order-files" className={card}>
            <h2 id="order-files" className="mb-3 text-lg font-bold">
              {t("files.title")}
            </h2>
            {reorderOf && (
              <p className="mb-3 text-sm text-ink-soft">
                {t.rich("files.reorderOf", {
                  reference: reorderOf,
                  ref: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
                })}
              </p>
            )}
            <OrderFiles
              orderId={order.id}
              access={access}
              open={filesOpen(order.status)}
              files={files
                .filter((file) => file.purpose === "artwork")
                .map((file) => ({ id: file.id, name: file.name, replaced: !!file.replacedAt }))}
            />
          </section>

          <section aria-labelledby="order-lines" className={card}>
            <h2 id="order-lines" className="mb-3 text-lg font-bold">
              {t("lines")}
            </h2>
            <ul className="divide-y">
              {items.map((item) => {
                const name = (item.config as { name?: { fr: string; ar?: string } } | null)?.name;
                return (
                  <li key={item.id} className="py-3 first:pt-0">
                    <div className="flex flex-wrap justify-between gap-3">
                      <span className="font-semibold">
                        <bdi>{name ? localized(name, locale) : item.designation}</bdi>
                      </span>
                      <span className="font-semibold whitespace-nowrap">
                        {money(lineTotal(item.totalHtMillimes))}
                      </span>
                    </div>
                    <p className="text-sm text-ink-muted">
                      {t("quantity", { count: item.quantity })}
                    </p>
                    {item.summary[locale].length > 0 && (
                      <p className="mt-1 text-sm text-ink-soft">
                        <bdi>{item.summary[locale].map((row) => row.value).join(" · ")}</bdi>
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 mb-3 text-xs text-ink-muted">
              {fromQuote ? t("linesHt") : t("linesTtc")}
            </p>
            <OrderTotals
              totals={{
                ht: order.totalHtMillimes,
                vat: order.vatMillimes,
                ttc: order.totalTtcMillimes,
              }}
              vatBasisPoints={order.vatBasisPoints}
              deposit={order.depositMillimes}
              depositBasisPoints={order.depositBasisPoints}
            />
          </section>
        </div>

        <aside className="space-y-4">
          <section aria-labelledby="order-payment" className={card}>
            <h2 id="order-payment" className="mb-2 text-lg font-bold">
              {t("payment.title")}
            </h2>
            <p className="font-medium">
              {t(`payment.method.${order.paymentMethod}`)} ·{" "}
              {t(`payment.status.${order.paymentStatus}`)}
            </p>
            {paymentText && order.paymentStatus !== "paid" && (
              <p className="mt-2 text-sm whitespace-pre-line text-ink-soft">
                <bdi>{paymentText}</bdi>
              </p>
            )}
            {order.paymentMethod !== "cash" && order.paymentStatus === "pending" && (
              <div className="mt-3">
                <PaymentProofButton orderId={order.id} access={access} />
              </div>
            )}
          </section>
          <section aria-labelledby="order-fulfilment" className={card}>
            <h2 id="order-fulfilment" className="mb-2 text-lg font-bold">
              {t("fulfilment.title")}
            </h2>
            <p className="font-medium">{t(`fulfilment.${order.fulfilment}`)}</p>
            {order.fulfilment === "delivery" && (
              <p className="mt-1 text-sm whitespace-pre-line text-ink-soft">
                <bdi>
                  {order.address}
                  {"\n"}
                  {order.city}
                </bdi>
              </p>
            )}
          </section>
          <section aria-labelledby="order-again" className={card}>
            <h2 id="order-again" className="mb-3 text-lg font-bold">
              {t("reorder.title")}
            </h2>
            {fromQuote ? (
              <p className="text-sm text-ink-soft">{t("reorder.fromQuote")}</p>
            ) : (
              <ReorderButton orderId={order.id} access={access} />
            )}
          </section>
          <a
            href={whatsappHref(contact.whatsapp, order.reference)}
            className="block text-center text-sm font-medium text-brand-purple underline underline-offset-4"
          >
            {t("whatsapp")}
          </a>
        </aside>
      </div>
    </>
  );
}
