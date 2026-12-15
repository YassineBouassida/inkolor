"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { describedByIds, FieldShell } from "@/components/product-form/controls";
import { Input } from "@/components/ui/input";
import type { ContactField, ContactInput } from "@/lib/quotes/actions";

// Name, phone and email for a quote request or an order, plus the honeypot. Uncontrolled: read with
// `contactFromForm` on submit. Errors come back from the server action.

const inputClass = "h-11 border-line-strong bg-white px-3 text-base";

/**
 * Ref for a step's heading: focused when it appears. Defined once, here: an inline callback
 * would be a new function each render, run again by React, and take the focus back.
 */
export const focusOnMount = (element: HTMLElement | null) => element?.focus();

/** The form's ref; once the server's errors are shown, focus goes to the first invalid field. */
export function useFocusFirstError(errors: ContactField[]) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (errors.length > 0) {
      form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
    }
  }, [errors]);
  return form;
}

export function contactFromForm(form: HTMLFormElement, locale: string): ContactInput {
  const data = new FormData(form);
  const text = (key: string) => String(data.get(key) ?? "");
  return {
    name: text("name"),
    phone: text("phone"),
    email: text("email"),
    company: text("company"),
    website: text("website"),
    locale: locale === "ar" ? "ar" : "fr",
  };
}

export function ContactFields({
  idPrefix,
  errors,
  company = false,
  emailRequired = false,
  defaults = {},
}: {
  idPrefix: string;
  errors: ContactField[];
  /** Also ask for a company name. */
  company?: boolean;
  /** An order needs an email (confirmation, then the BAT). */
  emailRequired?: boolean;
  /** Starting values (an order from a quote already knows the customer). */
  defaults?: Partial<Record<"name" | "phone" | "email" | "company", string>>;
}) {
  const t = useTranslations("Quote");
  const field = (key: "name" | "phone" | "email" | "company") => {
    const id = `${idPrefix}-${key}`;
    const error = key !== "company" && errors.includes(key) ? t(`errors.${key}`) : undefined;
    const hint =
      key === "phone"
        ? t("phoneHint")
        : key === "email"
          ? t(emailRequired ? "emailOrderHint" : "emailHint")
          : undefined;
    return { id, error, hint, describedBy: describedByIds(id, hint, error) };
  };
  const name = field("name");
  const phone = field("phone");
  const email = field("email");
  const firm = field("company");

  return (
    <>
      <div className="flex flex-wrap gap-4">
        <div className="min-w-0 flex-[1_1_200px]">
          <FieldShell id={name.id} label={t("name")} required error={name.error}>
            <Input
              id={name.id}
              name="name"
              defaultValue={defaults.name}
              autoComplete="name"
              required
              maxLength={150}
              aria-invalid={!!name.error}
              aria-describedby={name.describedBy}
              className={inputClass}
            />
          </FieldShell>
        </div>
        <div className="min-w-0 flex-[1_1_200px]">
          <FieldShell
            id={phone.id}
            label={t("phone")}
            required
            hint={phone.hint}
            error={phone.error}
          >
            <Input
              id={phone.id}
              name="phone"
              defaultValue={defaults.phone}
              type="tel"
              autoComplete="tel"
              dir="ltr"
              required
              maxLength={30}
              aria-invalid={!!phone.error}
              aria-describedby={phone.describedBy}
              className={cn(inputClass, "text-start rtl:text-end")}
            />
          </FieldShell>
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="min-w-0 flex-[1_1_200px]">
          <FieldShell
            id={email.id}
            label={t(emailRequired ? "emailRequired" : "email")}
            required={emailRequired}
            hint={email.hint}
            error={email.error}
          >
            <Input
              id={email.id}
              name="email"
              defaultValue={defaults.email}
              required={emailRequired}
              type="email"
              autoComplete="email"
              dir="ltr"
              maxLength={255}
              aria-invalid={!!email.error}
              aria-describedby={email.describedBy}
              className={cn(inputClass, "text-start rtl:text-end")}
            />
          </FieldShell>
        </div>
        {company && (
          <div className="min-w-0 flex-[1_1_200px]">
            <FieldShell id={firm.id} label={t("company")}>
              <Input
                id={firm.id}
                name="company"
                defaultValue={defaults.company}
                autoComplete="organization"
                maxLength={150}
                className={inputClass}
              />
            </FieldShell>
          </div>
        )}
      </div>
      {/* Honeypot: off screen and out of the tab order; people never fill it, bots do. */}
      <div aria-hidden className="absolute inset-s-[-10000px] h-px w-px overflow-hidden">
        <label htmlFor={`${idPrefix}-website`}>{t("honeypot")}</label>
        <input id={`${idPrefix}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
    </>
  );
}
