"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { describedByIds, FieldShell, FilesControl } from "@/components/product-form/controls";
import {
  ContactFields,
  contactFromForm,
  useFocusFirstError,
} from "@/components/quote/contact-fields";
import { QuoteSent } from "@/components/quote/quote-sent";
import { Button } from "@/components/ui/button";
import { localized } from "@/lib/localized";
import { submitContactRequest, type ContactField, type QuoteResult } from "@/lib/quotes/actions";

// docs/LANDING.md §11: a request with a message and an optional file, stored like the product
// forms' requests (source "contact").

const fileFormats = ["pdf", "ai", "eps", "jpg", "png", "tiff"];
const selectClass =
  "h-11 w-full rounded-lg border border-line-strong bg-white px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function ContactForm({ products }: { products: { slug: string; name: string }[] }) {
  const t = useTranslations("Home.contact.form");
  const quote = useTranslations("Quote");
  const locale = useLocale();
  const [files, setFiles] = useState<string[]>([]);
  const [errors, setErrors] = useState<ContactField[]>([]);
  const formRef = useFocusFirstError(errors);
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState<Extract<QuoteResult, { ok: true }> | null>(null);
  const [pending, startTransition] = useTransition();
  const messageError = errors.includes("message") ? quote("errors.message") : undefined;

  function send(form: HTMLFormElement) {
    const data = new FormData(form);
    const contact = contactFromForm(form, locale);
    startTransition(async () => {
      let result: QuoteResult;
      try {
        result = await submitContactRequest({
          product: String(data.get("product") ?? ""),
          message: String(data.get("message") ?? ""),
          files,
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
      setFailure(quote(`errors.${result.error}`));
    });
  }

  if (sent) {
    return (
      <QuoteSent
        reference={sent.reference}
        email={sent.email}
        whatsappUrl={sent.whatsappUrl}
        onAnother={() => {
          setSent(null);
          setFiles([]);
          setErrors([]);
          setFailure(null);
        }}
        className="min-w-0 flex-[1_1_460px] self-start"
      />
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      aria-label={t("label")}
      onSubmit={(event) => {
        event.preventDefault();
        send(event.currentTarget);
      }}
      className="relative flex min-w-0 flex-[1_1_460px] flex-col gap-4 self-start rounded-2xl border bg-white p-5 sm:p-7"
    >
      <ContactFields idPrefix="contact" errors={errors} />
      <FieldShell id="contact-product" label={t("product")}>
        <select id="contact-product" name="product" defaultValue="" className={selectClass}>
          <option value="">{t("productPlaceholder")}</option>
          {products.map((product) => (
            <option key={product.slug} value={product.slug}>
              {product.name}
            </option>
          ))}
          <option value="autre">{t("otherProduct")}</option>
        </select>
      </FieldShell>
      <FieldShell id="contact-message" label={t("message")} required error={messageError}>
        <textarea
          id="contact-message"
          name="message"
          rows={4}
          required
          maxLength={5000}
          aria-invalid={!!messageError}
          aria-describedby={describedByIds("contact-message", undefined, messageError)}
          className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
        />
      </FieldShell>
      <FieldShell id="contact-file" label={t("file")}>
        <FilesControl
          id="contact-file"
          value={files}
          onChange={(next) => setFiles(next ?? [])}
          invalid={false}
          text={(value) => localized(value, locale)}
          accept={fileFormats}
          maxFiles={3}
          purpose="artwork"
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
      <Button type="submit" disabled={pending} className="h-[50px] text-base font-semibold">
        {pending ? quote("sending") : t("submit")}
      </Button>
    </form>
  );
}
