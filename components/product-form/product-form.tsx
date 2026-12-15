"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import {
  Controller,
  useForm,
  useWatch,
  type FieldError,
  type FieldErrors,
  type Resolver,
} from "react-hook-form";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import type { Catalog, Field, Localized, Product } from "@/lib/forms/definition";
import {
  buildZodSchema,
  customSize,
  defaultMaxLength,
  defaultValues,
  formFields,
  matches,
  quoteReasons,
  resolveOptions,
  resolveTiers,
  visibleFieldKeys,
  type FormValues,
  type QuoteReason,
  type SizeValue,
} from "@/lib/forms/engine";
import { expectedPages, expectedSizeMm, fileChecks, pagesCheck } from "@/lib/artwork/checks";
import { localized } from "@/lib/localized";
import { previewModel } from "@/lib/forms/preview";
import { formatDinars } from "@/lib/money";
import { productPrice } from "@/lib/pricing/actions";
import { ArtworkField, defaultArtworkAccept, type ArtworkFile } from "./artwork-field";
import { FormatPreview } from "./format-preview";
import {
  CardsControl,
  CheckboxesControl,
  describedByIds,
  DimensionsControl,
  FieldShell,
  FilesControl,
  NumberControl,
  SelectControl,
  SizeControl,
  TextControl,
  TiersControl,
  ToggleControl,
} from "./controls";

// <ProductForm>: any product of seed/products.json as a form (docs/PRODUCT-FORMS.md §2).
// Prices are computed on the server (lib/pricing/actions.ts) as the choices change; without one
// the configuration is "Sur devis".

export type ProductPrice = { unitMillimes: number; totalMillimes: number } | null;

/** What comes with the values: quote or order, and the uploaded print files (`uploads` ids). */
export type SubmitContext = { quote: boolean; artwork: { id: string; name: string }[] };

type ArtworkRules = { accept?: string[]; optional?: boolean; bleedMm?: number };

export function ProductForm({
  product,
  catalog,
  price = null,
  compact = false,
  onSubmit,
}: {
  product: Product;
  catalog: Catalog;
  price?: ProductPrice;
  /** Fields only, with the button at the end: no request box (the /sur-mesure form). */
  compact?: boolean;
  onSubmit: (values: FormValues, context: SubmitContext) => Promise<void> | void;
}) {
  const t = useTranslations("ProductForm");
  const locale = useLocale();
  const text = (value: Localized) => localized(value, locale);
  const fields = useMemo(() => formFields(product, catalog), [product, catalog]);
  const schema = useMemo(() => buildZodSchema(product, catalog), [product, catalog]);
  const form = useForm<FormValues>({
    // The schema preprocesses (drops hidden fields), so its types can't be inferred: values are
    // FormValues in and out.
    resolver: zodResolver(schema as never) as unknown as Resolver<FormValues>,
    defaultValues: defaultValues(product, catalog),
    mode: "onTouched",
    // Controls aren't plain inputs: focusFirstError does it from the DOM instead.
    shouldFocusError: false,
  });
  const values = useWatch({ control: form.control }) as FormValues;
  const shown = visibleFieldKeys(fields, values);
  const reasons = quoteReasons(product, catalog, values);
  // The live price (P3.1): asked of the server once the choices settle, never computed here.
  const [livePrice, setLivePrice] = useState<ProductPrice>(price);
  const choices = JSON.stringify(values);
  const priced = product.pricing.mode !== "quote" && reasons.length === 0;
  useEffect(() => {
    if (!priced) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let next: ProductPrice = null;
      try {
        next = await productPrice(product.slug, JSON.parse(choices));
      } catch {
        // Offline or refused: "Sur devis" until the next change.
      }
      if (!cancelled) setLivePrice(next);
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [choices, priced, product.slug]);
  const quote = !priced || livePrice === null;
  const preview = previewModel(product, values);
  const [failedSubmit, setFailedSubmit] = useState(false);

  // Print files: asked for when the product has artwork rules and the customer has a file
  // ("Votre fichier" → "J'ai mon fichier"), shown right after that question.
  const [artworkFiles, setArtworkFiles] = useState<ArtworkFile[]>([]);
  const artworkRules = (product.artwork ?? null) as ArtworkRules | null;
  const hasDesignField = fields.some((field) => field.key === "design");
  const wantsArtwork = !!artworkRules && (!hasDesignField || values.design === "upload");
  const artworkAfter = hasDesignField ? "design" : fields.at(-1)?.key;
  const uploading = wantsArtwork && artworkFiles.some((file) => file.status === "uploading");
  const artworkPages = wantsArtwork ? artworkFiles.flatMap((file) => file.pages ?? []) : [];
  const artwork = artworkPages.length > 0 ? { pages: artworkPages } : undefined;
  let artworkSpec: string | null = null;
  if (preview) {
    const { withBleed } = expectedSizeMm(preview);
    const size = { w: Math.round(withBleed.wMm), h: Math.round(withBleed.hMm) };
    artworkSpec =
      preview.bleedMm > 0
        ? t("artwork.spec", { ...size, bleed: preview.bleedMm })
        : t("artwork.specNoBleed", size);
  }
  const analysed = artworkFiles.flatMap((file) => (file.facts ? [file.facts] : []));
  const pagesBadge = pagesCheck(analysed, expectedPages(product, catalog, values), product);

  // A file still uploading holds the request back: its id isn't known yet.
  const busy = form.formState.isSubmitting || uploading;
  const submitLabel = uploading
    ? t("artwork.waiting")
    : form.formState.isSubmitting
      ? t("box.sending")
      : quote
        ? t("box.requestQuote")
        : t("box.addToCart");

  function errorText(
    field: Field,
    error: FieldError | undefined,
    axis?: string,
  ): string | undefined {
    if (!error?.message) return undefined;
    const code = error.message;
    const unit =
      field.type === "dimensions" || field.type === "size"
        ? t(`units.${field.unit}`)
        : field.type === "quantity"
          ? t("units.pieces")
          : "";
    let limits: { min?: number; max?: number } = {};
    if (field.type === "number" || field.type === "dimensions") limits = field;
    if (field.type === "quantity") limits = { min: field.min ?? 1, max: field.max };
    if (field.type === "size" && field.custom) {
      const factor = field.unit === "cm" ? 10 : 1;
      limits =
        axis === "h"
          ? { min: field.custom.minH / factor, max: field.custom.maxH / factor }
          : { min: field.custom.minW / factor, max: field.custom.maxW / factor };
    }
    switch (code) {
      case "required":
        return t("errors.required");
      case "min":
        return t("errors.min", { min: limits.min ?? 0, unit });
      case "max":
        return t("errors.max", { max: limits.max ?? 0, unit });
      case "maxLength":
        return t("errors.maxLength", {
          max:
            field.type === "text" || field.type === "textarea"
              ? (field.maxLength ?? defaultMaxLength[field.type])
              : 0,
        });
      case "maxFiles":
        return t("errors.maxFiles", { max: field.type === "file" ? field.maxFiles : 0 });
      case "rule": {
        const rule = product.rules?.find(
          (r) => r.then.field === field.key && matches(r.if, values),
        );
        return rule ? text(rule.message) : t("errors.invalid");
      }
      default:
        return t("errors.invalid");
    }
  }

  const submit = form.handleSubmit(
    async (data) => {
      setFailedSubmit(false);
      const sent = wantsArtwork
        ? artworkFiles.flatMap((file) => (file.id ? [{ id: file.id, name: file.name }] : []))
        : [];
      await onSubmit(data, { quote, artwork: sent });
    },
    (errors) => {
      setFailedSubmit(true);
      // Focus the first invalid field, in form order, so keyboard users land on the problem.
      const first = fields.find((field) => field.key in errors);
      const wrapper = first && document.querySelector(`[data-field="field-${first.key}"]`);
      wrapper
        ?.querySelector<HTMLElement>("input:not([disabled]), textarea, button:not([disabled])")
        ?.focus();
    },
  );

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={t("label", { product: text(product.name) })}
      className={cn("grid gap-8", !compact && "lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start")}
    >
      <div className="space-y-7 rounded-2xl border bg-white p-5 sm:p-7">
        {preview && (
          <FormatPreview model={preview} artwork={artwork} className="border-b pb-6 lg:hidden" />
        )}
        {failedSubmit && Object.keys(form.formState.errors).length > 0 && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            {t("errors.summary")}
          </p>
        )}
        {fields
          .filter((field) => shown.has(field.key))
          .map((field) => (
            <Fragment key={field.key}>
              <Controller
                name={field.key}
                control={form.control}
                render={({ field: controller, fieldState }) => {
                  const id = `field-${field.key}`;
                  const nested = fieldState.error as (FieldError & FieldErrors) | undefined;
                  const error = errorText(field, nested);
                  const hint = field.hint ? text(field.hint) : undefined;
                  const common = {
                    id,
                    value: controller.value as never,
                    onChange: (next: unknown) => {
                      controller.onChange(next);
                      controller.onBlur();
                    },
                    invalid: !!fieldState.error,
                    describedBy: describedByIds(id, hint, error),
                    text,
                  };
                  const shell = (control: React.ReactNode, group = false) => (
                    <FieldShell
                      id={id}
                      label={text(field.label)}
                      hint={hint}
                      required={field.required}
                      error={error}
                      group={group}
                    >
                      {control}
                    </FieldShell>
                  );

                  switch (field.type) {
                    case "select":
                      return shell(
                        <SelectControl {...common} options={resolveOptions(field, catalog)} />,
                      );
                    case "cards":
                      return shell(
                        <CardsControl {...common} options={resolveOptions(field, catalog)} />,
                        true,
                      );
                    case "checkboxes":
                      return shell(
                        <CheckboxesControl {...common} options={resolveOptions(field, catalog)} />,
                        true,
                      );
                    case "toggle":
                      return shell(<ToggleControl {...common} />);
                    case "number":
                      return shell(
                        <NumberControl
                          {...common}
                          min={field.min}
                          max={field.max}
                          step={field.step}
                        />,
                      );
                    case "text":
                    case "textarea":
                      return shell(
                        <TextControl
                          {...common}
                          multiline={field.type === "textarea"}
                          maxLength={field.maxLength ?? defaultMaxLength[field.type]}
                        />,
                      );
                    case "size":
                      return shell(
                        <SizeControl
                          {...common}
                          field={field}
                          errors={{
                            w: errorText(field, nested?.wMm as FieldError | undefined, "w"),
                            h: errorText(field, nested?.hMm as FieldError | undefined, "h"),
                          }}
                        />,
                        true,
                      );
                    case "dimensions":
                      return shell(
                        <DimensionsControl
                          {...common}
                          field={field}
                          errors={Object.fromEntries(
                            field.axes.map((axis) => [
                              axis,
                              errorText(field, nested?.[axis] as FieldError | undefined),
                            ]),
                          )}
                        />,
                        true,
                      );
                    case "quantity": {
                      const tiers = resolveTiers(field, catalog);
                      return tiers
                        ? shell(
                            <TiersControl {...common} tiers={tiers} unit={t("units.pieces")} />,
                            true,
                          )
                        : shell(
                            <NumberControl
                              {...common}
                              min={field.min ?? 1}
                              max={field.max ?? 1_000_000}
                              unit={t("units.pieces")}
                            />,
                          );
                    }
                    case "file":
                      return shell(
                        <FilesControl
                          {...common}
                          accept={field.accept}
                          maxFiles={field.maxFiles}
                        />,
                      );
                  }
                }}
              />
              {wantsArtwork && field.key === artworkAfter && artworkRules && (
                <ArtworkField
                  files={artworkFiles}
                  setFiles={setArtworkFiles}
                  accept={artworkRules.accept ?? defaultArtworkAccept}
                  optional={artworkRules.optional === true}
                  spec={artworkSpec}
                  checksFor={(facts) => fileChecks(facts, preview, product)}
                  pages={pagesBadge}
                />
              )}
            </Fragment>
          ))}
        {compact && (
          <Button type="submit" disabled={busy} className="h-12 px-6 text-base font-semibold">
            {submitLabel}
          </Button>
        )}
      </div>

      {!compact && (
        <>
          <RequestBox
            className="hidden lg:sticky lg:top-28 lg:block"
            preview={preview && <FormatPreview model={preview} artwork={artwork} />}
            product={product}
            fields={fields}
            values={values}
            catalog={catalog}
            price={livePrice}
            reasons={reasons}
            quote={quote}
            busy={busy}
            submitLabel={submitLabel}
          />
          {/* Phones: a compact bar that stays above the Appeler / WhatsApp / Devis bar. */}
          <div className="sticky bottom-14 z-30 -mx-4 flex items-center justify-between gap-3 border-t bg-white px-4 py-3 shadow-[0_-2px_8px_rgb(0_0_0/.06)] lg:hidden">
            <p className="text-sm font-semibold text-brand-purple">
              {quote ? (
                t("box.onQuote")
              ) : (
                <bdi dir="ltr">{livePrice && formatDinars(livePrice.totalMillimes)}</bdi>
              )}
            </p>
            <Button type="submit" disabled={busy} className="h-11 px-5 font-semibold">
              {submitLabel}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}

function RequestBox({
  className,
  preview,
  product,
  fields,
  values,
  catalog,
  price,
  reasons,
  quote,
  busy,
  submitLabel,
}: {
  className?: string;
  preview: React.ReactNode;
  product: Product;
  fields: Field[];
  values: FormValues;
  catalog: Catalog;
  price: ProductPrice;
  reasons: QuoteReason[];
  quote: boolean;
  busy: boolean;
  submitLabel: string;
}) {
  const t = useTranslations("ProductForm");
  const locale = useLocale();
  const text = (value: Localized) => localized(value, locale);

  const quantityField = fields.find((field) => field.type === "quantity");
  const quantity = quantityField ? values[quantityField.key] : undefined;
  const sizeField = fields.find((field) => field.type === "size");
  const size = sizeField ? (values[sizeField.key] as SizeValue | undefined) : undefined;
  let format: string | null = null;
  if (sizeField?.type === "size" && size) {
    const preset = sizeField.presets.find((p) => p.value === size.preset);
    const factor = sizeField.unit === "cm" ? 10 : 1;
    format =
      preset && size.preset !== customSize
        ? text(preset.label)
        : `${size.wMm / factor} × ${size.hMm / factor} ${t(`units.${sizeField.unit}`)}`;
  }
  const reasonLabels = reasons.flatMap((reason) => {
    if (reason.kind === "product") return [];
    const field = fields.find((f) => f.key === reason.field);
    if (!field) return [];
    if (reason.kind === "toggle") return [text(field.label)];
    const option = resolveOptions(field, catalog).find((o) => o.value === reason.value);
    return [option ? text(option.label) : text(field.label)];
  });

  return (
    <aside
      className={cn("space-y-4 rounded-2xl border bg-white p-5", className)}
      aria-label={t("box.title")}
    >
      {preview}
      <h2 className="text-lg font-semibold">{t("box.title")}</h2>
      <p className="text-sm text-ink-muted">{text(product.name)}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {format && (
          <>
            <dt className="text-ink-muted">{t("box.format")}</dt>
            <dd className="font-medium">
              <bdi>{format}</bdi>
            </dd>
          </>
        )}
        {typeof quantity === "number" && (
          <>
            <dt className="text-ink-muted">{t("box.quantity")}</dt>
            <dd className="font-medium" dir="ltr">
              {quantity.toLocaleString("fr-FR")} {t("units.pieces")}
            </dd>
          </>
        )}
      </dl>
      <div className="rounded-xl bg-purple-tint p-4" aria-live="polite">
        {quote || !price ? (
          <>
            <p className="font-semibold text-brand-purple">{t("box.onQuote")}</p>
            {reasonLabels.length > 0 ? (
              <>
                <p className="mt-1 text-sm text-ink-soft">{t("box.quoteBecause")}</p>
                <ul className="mt-1 list-disc ps-5 text-sm text-ink-soft">
                  {reasonLabels.map((label) => (
                    <li key={label}>
                      <bdi>{label}</bdi>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-1 text-sm text-ink-soft">{t("box.onQuoteText")}</p>
            )}
          </>
        ) : (
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt>{t("box.unitPrice")}</dt>
              <dd dir="ltr">{formatDinars(price.unitMillimes)}</dd>
            </div>
            <div className="flex justify-between gap-4 text-base font-semibold">
              <dt>{t("box.total")}</dt>
              <dd dir="ltr">{formatDinars(price.totalMillimes)}</dd>
            </div>
          </dl>
        )}
      </div>
      <Button type="submit" disabled={busy} className="h-[50px] w-full text-base font-semibold">
        {submitLabel}
      </Button>
    </aside>
  );
}
