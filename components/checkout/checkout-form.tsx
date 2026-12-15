"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Paperclip, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { OrderTotals } from "@/components/cart/order-totals";
import { choiceClass, describedByIds, FieldShell } from "@/components/product-form/controls";
import {
  ContactFields,
  contactFromForm,
  focusOnMount,
  useFocusFirstError,
} from "@/components/quote/contact-fields";
import { cartEmptied } from "@/components/site/cart-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Fulfilment, PaymentMethod } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { uploadFile } from "@/lib/artwork/upload";
import { formatDinars } from "@/lib/money";
import { placeOrder, type OrderResult, type OrderSource } from "@/lib/orders/actions";
import type { CheckoutField } from "@/lib/orders/checkout";
import type { ContactField } from "@/lib/quotes/actions";

// The checkout (docs/PLAN.md P3.3): contact, pickup or delivery, payment, and the order in plain
// words beside it. The server prices everything again; the total shown here goes with the order
// so a price that moved meanwhile is caught.

export type CheckoutSummary = {
  lines: {
    key: string;
    name: string;
    summary: { label: string; value: string }[];
    quantity: number;
    /** TTC for cart lines, HT for a quote's lines (as on the quote). */
    total: number;
  }[];
  linesAre: "ttc" | "ht";
  totals: { ht: number; vat: number; ttc: number };
  vatBasisPoints: number;
  deposit: number | null;
  depositBasisPoints: number | null;
};

type Placed = Extract<OrderResult, { ok: true }>;
type Proof =
  | { status: "uploading"; name: string; percent: number }
  | { status: "done"; id: string; name: string };

const inputClass = "h-11 border-line-strong bg-white px-3 text-base";
const methods = ["cash", "transfer", "d17"] as const satisfies readonly PaymentMethod[];

export function CheckoutForm({
  source,
  summary,
  payment,
  defaults,
  header,
}: {
  /** The page title (and the quote it comes from), hidden once the order is placed. */
  header: React.ReactNode;
  source: OrderSource;
  summary: CheckoutSummary;
  /** The shop's instructions (null: not given yet). */
  payment: { transfer: string | null; d17: string | null };
  defaults?: { name?: string; phone?: string; email?: string; company?: string };
}) {
  const t = useTranslations("Checkout");
  const locale = useLocale();
  const router = useRouter();
  const [fulfilment, setFulfilment] = useState<Fulfilment>("pickup");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [proof, setProof] = useState<Proof | null>(null);
  const [proofError, setProofError] = useState(false);
  const [errors, setErrors] = useState<CheckoutField[]>([]);
  const formRef = useFocusFirstError(errors as ContactField[]);
  const [failure, setFailure] = useState<string | null>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [pending, startTransition] = useTransition();
  const money = (millimes: number) => <bdi dir="ltr">{formatDinars(millimes)}</bdi>;
  const instructions = (chosen: PaymentMethod) =>
    chosen === "cash" ? t("paymentCash") : (payment[chosen] ?? t("toConfirm"));

  function field(key: Exclude<CheckoutField, "name" | "phone" | "email">, hint?: string) {
    const id = `checkout-${key}`;
    const error = errors.includes(key) ? t(`errors.${key}`) : undefined;
    return { id, error, hint, describedBy: describedByIds(id, hint, error) };
  }

  async function addProof(file: File | undefined) {
    if (!file) return;
    setProofError(false);
    setProof({ status: "uploading", name: file.name, percent: 0 });
    try {
      const { id } = await uploadFile(file, { purpose: "payment_proof" }, (percent) =>
        setProof({ status: "uploading", name: file.name, percent }),
      );
      setProof({ status: "done", id, name: file.name });
    } catch {
      setProof(null);
      setProofError(true);
    }
  }

  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? "");
    startTransition(async () => {
      let result: OrderResult;
      try {
        result = await placeOrder({
          from: source,
          contact: contactFromForm(form, locale),
          details: {
            fulfilment,
            city: text("city"),
            address: text("address"),
            payment: method,
            taxId: text("taxId"),
            message: text("message"),
            proof: method !== "cash" && proof?.status === "done" ? proof.id : null,
          },
          expectedTotalTtc: summary.totals.ttc,
        });
      } catch {
        result = { ok: false, error: "server" };
      }
      if (result.ok) {
        setPlaced(result);
        if (source.kind === "cart") cartEmptied();
        return;
      }
      setErrors(result.error === "invalid" ? result.fields : []);
      setFailure(result.error === "invalid" ? null : t(`errors.${result.error}`));
      // New prices, or a cart changed elsewhere: show them.
      if (result.error === "changed") router.refresh();
    });
  }

  if (placed) {
    return (
      <section
        aria-labelledby="order-placed-title"
        className="mx-auto max-w-[720px] rounded-2xl border bg-white p-6 sm:p-8"
      >
        <CircleCheck className="mb-3 size-10 text-emerald-600" strokeWidth={1.5} aria-hidden />
        <h1
          id="order-placed-title"
          tabIndex={-1}
          ref={focusOnMount}
          className="text-2xl font-bold outline-none"
        >
          {t("placed.title")}
        </h1>
        {placed.reference && (
          <p className="mt-3 inline-block rounded-lg bg-purple-tint px-4 py-2 text-lg font-semibold text-brand-purple">
            {t.rich("placed.reference", {
              reference: placed.reference,
              ref: (chunks) => (
                <bdi dir="ltr" data-testid="order-reference">
                  {chunks}
                </bdi>
              ),
            })}
          </p>
        )}
        <p className="mt-4 text-ink-soft">{t("placed.email", { email: placed.email })}</p>
        <dl className="mt-5 grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="text-ink-muted">{t("placed.total")}</dt>
          <dd className="text-end font-bold">{money(placed.totalTtc)}</dd>
          {placed.deposit !== null && (
            <>
              <dt className="text-ink-muted">{t("placed.deposit")}</dt>
              <dd className="text-end font-semibold">{money(placed.deposit)}</dd>
            </>
          )}
        </dl>
        <div className="mt-5 rounded-xl bg-paper p-4">
          <p className="font-semibold">{t(`payment.${placed.payment}`)}</p>
          <p className="mt-1 whitespace-pre-line text-ink-soft">
            <bdi>{instructions(placed.payment)}</bdi>
          </p>
        </div>
        <p className="mt-5 text-ink-soft">{t("placed.next")}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {placed.orderUrl && (
            <Button asChild className="h-12 px-6 text-base font-semibold">
              <a href={placed.orderUrl}>{t("placed.follow")}</a>
            </Button>
          )}
          {placed.whatsappUrl && (
            <Button asChild variant="outline" className="h-12 px-5 text-base font-semibold">
              <a href={placed.whatsappUrl}>{t("placed.whatsapp")}</a>
            </Button>
          )}
          <Button
            asChild
            variant="ghost"
            className="h-12 px-4 text-base font-semibold text-brand-purple underline underline-offset-4"
          >
            <Link href="/">{t("placed.home")}</Link>
          </Button>
        </div>
      </section>
    );
  }

  const taxId = field("taxId", t("taxIdHint"));
  const city = field("city");
  const address = field("address");
  const message = field("message");

  return (
    <>
      {header}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <form
          ref={formRef}
          noValidate
          aria-labelledby="checkout-title"
          onSubmit={(event) => {
            event.preventDefault();
            submit(event.currentTarget);
          }}
          className="relative space-y-8 rounded-2xl border bg-white p-6 sm:p-8"
        >
          <section className="space-y-5" aria-labelledby="checkout-contact">
            <h2 id="checkout-contact" className="text-xl font-bold">
              {t("contactTitle")}
            </h2>
            <ContactFields
              idPrefix="checkout"
              errors={errors.filter((key): key is ContactField =>
                ["name", "phone", "email"].includes(key),
              )}
              company
              emailRequired
              defaults={defaults}
            />
            <FieldShell id={taxId.id} label={t("taxId")} hint={taxId.hint} error={taxId.error}>
              <Input
                id={taxId.id}
                name="taxId"
                dir="ltr"
                maxLength={30}
                autoComplete="off"
                aria-invalid={!!taxId.error}
                aria-describedby={taxId.describedBy}
                className={cn(inputClass, "max-w-xs text-start uppercase rtl:text-end")}
              />
            </FieldShell>
          </section>

          <FieldShell id="checkout-fulfilment" label={t("fulfilmentTitle")} group required>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["pickup", "delivery"] as const).map((value) => (
                <label key={value} className={choiceClass}>
                  <span className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="fulfilment"
                      value={value}
                      checked={fulfilment === value}
                      onChange={() => setFulfilment(value)}
                      className="size-4 shrink-0 accent-brand-purple"
                    />
                    <span className="font-medium">{t(value)}</span>
                  </span>
                  <span className="ps-6.5 text-[13px] text-ink-muted">{t(`${value}Hint`)}</span>
                </label>
              ))}
            </div>
            {fulfilment === "delivery" && (
              <div className="mt-4 flex flex-wrap gap-4">
                <div className="min-w-0 flex-[1_1_160px]">
                  <FieldShell id={city.id} label={t("city")} required error={city.error}>
                    <Input
                      id={city.id}
                      name="city"
                      autoComplete="address-level2"
                      maxLength={100}
                      aria-invalid={!!city.error}
                      aria-describedby={city.describedBy}
                      className={inputClass}
                    />
                  </FieldShell>
                </div>
                <div className="min-w-0 flex-[2_1_260px]">
                  <FieldShell id={address.id} label={t("address")} required error={address.error}>
                    <Input
                      id={address.id}
                      name="address"
                      autoComplete="street-address"
                      maxLength={500}
                      aria-invalid={!!address.error}
                      aria-describedby={address.describedBy}
                      className={inputClass}
                    />
                  </FieldShell>
                </div>
              </div>
            )}
          </FieldShell>

          <FieldShell id="checkout-payment" label={t("paymentTitle")} group required>
            <div className="grid gap-2 sm:grid-cols-3">
              {methods.map((value) => (
                <label key={value} className={choiceClass}>
                  <span className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="payment"
                      value={value}
                      checked={method === value}
                      onChange={() => setMethod(value)}
                      className="size-4 shrink-0 accent-brand-purple"
                    />
                    <span className="font-medium">{t(`payment.${value}`)}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-3 rounded-xl bg-paper p-4 text-sm" aria-live="polite">
              <p className="font-medium">{t(`paymentHint.${method}`)}</p>
              {method !== "cash" && (
                <p className="mt-1 whitespace-pre-line text-ink-soft">
                  <bdi>{instructions(method)}</bdi>
                </p>
              )}
              {summary.deposit !== null && summary.depositBasisPoints !== null && (
                <p className="mt-2 font-medium">
                  {t.rich("deposit", {
                    rate: summary.depositBasisPoints / 100,
                    amount: formatDinars(summary.deposit),
                    price: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
                  })}
                </p>
              )}
            </div>
            {method !== "cash" && (
              <div className="mt-4 space-y-2">
                <p className="text-[15px] font-semibold">{t("proof")}</p>
                <p id="checkout-proof-hint" className="text-[13px] text-ink-muted">
                  {t("proofHint")}
                </p>
                {proof ? (
                  <p className="flex flex-wrap items-center gap-2 text-sm" role="status">
                    <Paperclip className="size-4 text-ink-muted" aria-hidden />
                    <bdi>
                      {proof.status === "uploading"
                        ? t("proofUploading", { name: proof.name, percent: proof.percent })
                        : t("proofDone", { name: proof.name })}
                    </bdi>
                    {proof.status === "done" && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-9 px-2 text-sm"
                        onClick={() => setProof(null)}
                      >
                        <X className="size-4" aria-hidden />
                        {t("proofRemove")}
                      </Button>
                    )}
                  </p>
                ) : (
                  <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-white px-4 text-sm font-medium hover:border-brand-purple has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
                    <Paperclip className="size-4" aria-hidden />
                    {t("proofButton")}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf"
                      aria-describedby="checkout-proof-hint"
                      className="sr-only"
                      data-testid="payment-proof"
                      onChange={(event) => {
                        void addProof(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                  </label>
                )}
                {proofError && (
                  <p role="alert" className="text-sm text-destructive">
                    {t("proofFailed")}
                  </p>
                )}
              </div>
            )}
          </FieldShell>

          <FieldShell id={message.id} label={t("message")} error={message.error}>
            <textarea
              id={message.id}
              name="message"
              rows={3}
              maxLength={2000}
              aria-invalid={!!message.error}
              aria-describedby={message.describedBy}
              className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </FieldShell>

          {failure && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            >
              {failure}
            </p>
          )}
          <Button
            type="submit"
            disabled={pending || proof?.status === "uploading"}
            className="h-12 w-full px-6 text-base font-semibold sm:w-auto"
          >
            {pending
              ? t("sending")
              : t.rich("submit", {
                  total: formatDinars(summary.totals.ttc),
                  price: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
                })}
          </Button>
        </form>

        <aside
          aria-labelledby="checkout-summary"
          className="h-fit space-y-4 rounded-2xl border bg-white p-5 lg:sticky lg:top-28"
        >
          <h2 id="checkout-summary" className="text-lg font-semibold">
            {t("summaryTitle")}
          </h2>
          <ul className="space-y-3 text-sm">
            {summary.lines.map((line) => (
              <li key={line.key} className="border-b pb-3 last:border-0">
                <div className="flex justify-between gap-3">
                  <span className="font-semibold">
                    <bdi>{line.name}</bdi>
                  </span>
                  <span className="shrink-0 font-semibold">{money(line.total)}</span>
                </div>
                <p className="text-ink-muted">{t("quantity", { count: line.quantity })}</p>
                {line.summary.length > 0 && (
                  <p className="mt-1 text-ink-soft">
                    <bdi>{line.summary.map((row) => row.value).join(" · ")}</bdi>
                  </p>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-muted">
            {summary.linesAre === "ttc" ? t("linesTtc") : t("linesHt")}
          </p>
          <OrderTotals
            totals={summary.totals}
            vatBasisPoints={summary.vatBasisPoints}
            deposit={summary.deposit}
            depositBasisPoints={summary.depositBasisPoints}
          />
        </aside>
      </div>
    </>
  );
}
