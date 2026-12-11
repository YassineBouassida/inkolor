"use client";

import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { focusOnMount } from "./contact-fields";

/** "Demande envoyée": the reference, the email note and "Continuer sur WhatsApp". */
export function QuoteSent({
  reference,
  email,
  whatsappUrl,
  onAnother,
  className,
}: {
  reference: string;
  email: string | null;
  whatsappUrl: string;
  onAnother: () => void;
  className?: string;
}) {
  const t = useTranslations("Quote.sent");

  return (
    <section
      aria-labelledby="quote-sent-title"
      className={cn("rounded-2xl border bg-white p-6 sm:p-8", className)}
    >
      <CircleCheck className="mb-3 size-10 text-emerald-600" strokeWidth={1.5} aria-hidden />
      <h2
        id="quote-sent-title"
        tabIndex={-1}
        ref={focusOnMount}
        className="text-2xl font-bold outline-none"
      >
        {t("title")}
      </h2>
      {reference && (
        <p className="mt-3 inline-block rounded-lg bg-purple-tint px-4 py-2 text-lg font-semibold text-brand-purple">
          {t.rich("reference", {
            reference,
            // The reference stays one left-to-right piece in Arabic.
            ref: (chunks) => (
              <bdi dir="ltr" data-testid="quote-reference">
                {chunks}
              </bdi>
            ),
          })}
        </p>
      )}
      <p className="mt-4 text-ink-soft">{t("text")}</p>
      {email && <p className="mt-2 text-ink-soft">{t("email", { email })}</p>}
      {whatsappUrl && (
        <>
          <p className="mt-6 text-sm text-ink-muted">{t("whatsappText")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button asChild className="h-12 px-6 text-base font-semibold">
              <a href={whatsappUrl}>{t("whatsapp")}</a>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-12 px-4 text-base font-semibold text-brand-purple underline underline-offset-4"
              onClick={onAnother}
            >
              {t("another")}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
