"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { Catalog, Product } from "@/lib/forms/definition";
import { configurationSummary, type SummaryLine } from "@/lib/forms/summary";
import { localized } from "@/lib/localized";
import { phoneInText, telHref, whatsappHref } from "@/lib/shop";
import { ProductForm } from "./product-form";

// The form of a product page. Until quote requests are stored (P1.10), submitting shows the
// configuration in plain words and sends it to the shop on WhatsApp.

export function ProductOrder({
  product,
  catalog,
  phone,
  whatsapp,
}: {
  product: Product;
  catalog: Catalog;
  phone: string;
  whatsapp: string;
}) {
  const t = useTranslations("Product");
  const units = useTranslations("ProductForm.units");
  const locale = useLocale();
  const [summary, setSummary] = useState<SummaryLine[] | null>(null);
  const name = localized(product.name, locale);

  const message = summary && [
    t("ready.message", { product: name }),
    ...summary.map((line) => t("ready.line", { label: line.label, value: line.value })),
  ];

  return (
    <>
      {/* Hidden, not unmounted, so "Modifier ma demande" comes back to the same choices. */}
      <div hidden={summary !== null}>
        <ProductForm
          product={product}
          catalog={catalog}
          onSubmit={(values, { artwork }) =>
            setSummary([
              ...configurationSummary(product, catalog, values, locale, {
                yes: t("words.yes"),
                no: t("words.no"),
                files: (count) => t("words.files", { count }),
                units: { mm: units("mm"), cm: units("cm"), pieces: units("pieces") },
              }),
              // Until P1.10 the shop can't open these from WhatsApp: the names say a file exists.
              ...(artwork.length > 0
                ? [
                    {
                      key: "artwork",
                      label: t("ready.artwork"),
                      value: artwork.map((file) => file.name).join(", "),
                    },
                  ]
                : []),
            ])
          }
        />
      </div>
      {summary && message && (
        <section
          aria-labelledby="ready-title"
          className="mx-auto max-w-[720px] rounded-2xl border bg-white p-6 sm:p-8"
        >
          <h2
            id="ready-title"
            tabIndex={-1}
            ref={(heading) => heading?.focus()}
            className="text-2xl font-bold outline-none"
          >
            {t("ready.title")}
          </h2>
          <p className="mt-2 text-ink-soft">{t("ready.text")}</p>
          <p className="mt-6 font-semibold">{name}</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px]">
            {summary.map((line) => (
              <div key={line.key} className="contents">
                <dt className="text-ink-muted">{line.label}</dt>
                <dd className="font-medium wrap-break-word">
                  <bdi>{line.value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild className="h-12 px-6 text-base font-semibold">
              <a href={whatsappHref(whatsapp, message.join("\n"))}>{t("ready.whatsapp")}</a>
            </Button>
            <Button asChild variant="outline" className="h-12 px-5 text-base font-semibold">
              <a href={telHref(phone)}>{t("ready.call", { phone: phoneInText(phone) })}</a>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-12 px-4 text-base font-semibold text-brand-purple underline underline-offset-4"
              onClick={() => setSummary(null)}
            >
              {t("ready.edit")}
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
