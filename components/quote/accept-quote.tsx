"use client";

import { useState, useTransition } from "react";
import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { acceptQuote, type AcceptResult } from "@/lib/quotes/accept";

/** "Accepter le devis" on the customer's quote page. */
export function AcceptQuote({
  id,
  expires,
  signature,
  accepted: initiallyAccepted,
}: {
  id: number;
  expires: string;
  signature: string;
  accepted: boolean;
}) {
  const t = useTranslations("QuoteLink");
  const [accepted, setAccepted] = useState(initiallyAccepted);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (accepted) {
    return (
      <p
        role="status"
        className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 font-medium text-emerald-800"
      >
        <CircleCheck className="size-5 shrink-0" aria-hidden />
        {t("accepted")}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">{t("acceptText")}</p>
      <Button
        type="button"
        disabled={pending}
        className="h-12 px-6 text-base font-semibold"
        onClick={() =>
          startTransition(async () => {
            let result: AcceptResult;
            try {
              result = await acceptQuote({ id, expires, signature });
            } catch {
              result = { ok: false, error: "server" };
            }
            if (result.ok) setAccepted(true);
            else setError(result.error === "unavailable" ? t("unavailable") : t("failed"));
          })
        }
      >
        {pending ? t("accepting") : t("accept")}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
