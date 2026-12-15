"use client";

import { useState, useTransition } from "react";
import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { acceptQuote, type AcceptResult } from "@/lib/quotes/accept";

/** "Accepter le devis" on the customer's quote page, then "Passer commande" (P3.3). */
export function AcceptQuote({
  id,
  expires,
  signature,
  accepted: initiallyAccepted,
  orderHref,
  orderReference,
}: {
  id: number;
  expires: string;
  signature: string;
  accepted: boolean;
  /** The checkout for this quote (its signed link). */
  orderHref: string;
  /** The order already made from it, if any. */
  orderReference: string | null;
}) {
  const t = useTranslations("QuoteLink");
  const [accepted, setAccepted] = useState(initiallyAccepted);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (accepted) {
    return (
      <div className="space-y-4">
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 font-medium text-emerald-800"
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          {orderReference
            ? t.rich("ordered", {
                reference: orderReference,
                ref: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
              })
            : t("accepted")}
        </p>
        {!orderReference && (
          <>
            <p className="text-sm text-ink-soft">{t("orderText")}</p>
            <Button asChild className="h-12 px-6 text-base font-semibold">
              <Link href={orderHref}>{t("order")}</Link>
            </Button>
          </>
        )}
      </div>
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
