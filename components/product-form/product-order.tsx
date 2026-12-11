"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ContactFields,
  focusOnMount,
  contactFromForm,
  useFocusFirstError,
} from "@/components/quote/contact-fields";
import { QuoteSent } from "@/components/quote/quote-sent";
import { Button } from "@/components/ui/button";
import type { Catalog, Product } from "@/lib/forms/definition";
import type { FormValues } from "@/lib/forms/engine";
import { configurationSummary, type SummaryLine } from "@/lib/forms/summary";
import { localized } from "@/lib/localized";
import { submitProductQuote, type ContactField, type QuoteResult } from "@/lib/quotes/actions";
import type { SubmitContext } from "./product-form";
import { ProductForm } from "./product-form";

// The form of a product page, in three steps: configure, "Vos coordonnées" (with the request in
// plain words), then the reference and "Continuer sur WhatsApp" (docs/PLAN.md P1.10).

type Configured = { values: FormValues; artwork: SubmitContext["artwork"]; lines: SummaryLine[] };
type Sent = Extract<QuoteResult, { ok: true }>;

export function ProductOrder({
  product,
  catalog,
  compact = false,
}: {
  product: Product;
  catalog: Catalog;
  /** The form without its request box, for a narrow column (/sur-mesure). */
  compact?: boolean;
}) {
  const t = useTranslations("Quote");
  const words = useTranslations("Product.words");
  const units = useTranslations("ProductForm.units");
  const locale = useLocale();
  const name = localized(product.name, locale);
  const [configured, setConfigured] = useState<Configured | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [errors, setErrors] = useState<ContactField[]>([]);
  const formRef = useFocusFirstError(errors);
  const [failure, setFailure] = useState<string | null>(null);
  // A new key starts a fresh form after "Faire une autre demande".
  const [formKey, setFormKey] = useState(0);
  const [pending, startTransition] = useTransition();

  function configure(values: FormValues, { artwork }: SubmitContext) {
    const lines = configurationSummary(product, catalog, values, locale, {
      yes: words("yes"),
      no: words("no"),
      files: (count) => words("files", { count }),
      units: { mm: units("mm"), cm: units("cm"), pieces: units("pieces") },
    });
    if (artwork.length > 0) {
      lines.push({
        key: "artwork",
        label: t("artwork"),
        value: artwork.map((file) => file.name).join(", "),
      });
    }
    setFailure(null);
    setConfigured({ values, artwork, lines });
  }

  function send(form: HTMLFormElement) {
    if (!configured) return;
    const contact = contactFromForm(form, locale);
    startTransition(async () => {
      let result: QuoteResult;
      try {
        result = await submitProductQuote({
          slug: product.slug,
          values: configured.values,
          artwork: configured.artwork.map((file) => file.id),
          contact,
        });
      } catch {
        result = { ok: false, error: "server" };
      }
      if (result.ok) {
        setSent(result);
        return;
      }
      setErrors(result.error === "invalid" ? result.fields : []);
      setFailure(t(`errors.${result.error}`));
    });
  }

  function another() {
    setSent(null);
    setConfigured(null);
    setErrors([]);
    setFormKey((key) => key + 1);
  }

  if (sent) {
    return (
      <QuoteSent
        reference={sent.reference}
        email={sent.email}
        whatsappUrl={sent.whatsappUrl}
        onAnother={another}
        className="mx-auto max-w-[720px]"
      />
    );
  }

  return (
    <>
      {/* Hidden, not unmounted, so "Modifier ma demande" comes back to the same choices. */}
      <div hidden={configured !== null}>
        <ProductForm
          key={formKey}
          product={product}
          catalog={catalog}
          compact={compact}
          onSubmit={configure}
        />
      </div>
      {configured && (
        <form
          ref={formRef}
          noValidate
          aria-labelledby="quote-contact-title"
          onSubmit={(event) => {
            event.preventDefault();
            send(event.currentTarget);
          }}
          className="relative mx-auto max-w-[720px] space-y-5 rounded-2xl border bg-white p-6 sm:p-8"
        >
          <div>
            <h2
              id="quote-contact-title"
              tabIndex={-1}
              ref={focusOnMount}
              className="text-2xl font-bold outline-none"
            >
              {t("contactTitle")}
            </h2>
            <p className="mt-2 text-ink-soft">{t("contactText")}</p>
          </div>
          <section aria-label={t("summaryTitle")} className="rounded-xl bg-paper p-4">
            <p className="font-semibold">{name}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
              {configured.lines.map((line) => (
                <div key={line.key} className="contents">
                  <dt className="text-ink-muted">{line.label}</dt>
                  <dd className="font-medium wrap-break-word">
                    <bdi>{line.value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <ContactFields idPrefix="quote" errors={errors} company />
          {failure && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            >
              {failure}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pending} className="h-12 px-6 text-base font-semibold">
              {pending ? t("sending") : t("submit")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              className="h-12 px-4 text-base font-semibold text-brand-purple underline underline-offset-4"
              onClick={() => setConfigured(null)}
            >
              {t("edit")}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
