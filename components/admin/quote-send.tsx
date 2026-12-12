"use client";

import { useState, useTransition } from "react";
import { FileDown, Mail, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { bt } from "@/lib/admin/i18n";
import { createQuotePdf, emailQuote, type QuoteSendResult } from "@/lib/admin/quote-actions";

// "Générer le devis PDF" → "Envoyer par email" or WhatsApp (docs/BACK-OFFICE.md).

export function QuoteSend({
  id,
  hasEmail,
  pdfs,
  whatsappUrl,
}: {
  id: number;
  hasEmail: boolean;
  /** Generated PDFs, newest first, with a signed download link. */
  pdfs: { id: string; label: string; href: string }[];
  whatsappUrl: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<QuoteSendResult>, success: string) {
    startTransition(async () => {
      let result: QuoteSendResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: "server" };
      }
      setMessage(
        result.ok
          ? { ok: true, text: success }
          : {
              ok: false,
              text:
                result.error === "noLines" || result.error === "noEmail" || result.error === "noPdf"
                  ? bt(`quote.send.${result.error}`)
                  : bt("quote.send.failed"),
            },
      );
      if (result.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending}
          className="h-10 px-4"
          onClick={() => run(() => createQuotePdf(id), bt("quote.send.generated"))}
        >
          <FileDown className="size-4" aria-hidden />
          {bt("quote.send.generate")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending || pdfs.length === 0 || !hasEmail}
          className="h-10 px-4"
          onClick={() => run(() => emailQuote(id), bt("quote.send.emailed"))}
        >
          <Mail className="size-4" aria-hidden />
          {bt("quote.send.email")}
        </Button>
        {pdfs.length > 0 && (
          <Button asChild variant="outline" className="h-10 px-4">
            <a href={whatsappUrl}>
              <MessageCircle className="size-4" aria-hidden />
              {bt("quote.send.whatsapp")}
            </a>
          </Button>
        )}
      </div>
      {!hasEmail && <p className="text-sm text-ink-muted">{bt("quote.send.noEmail")}</p>}
      {message && (
        <p
          role="status"
          className={message.ok ? "text-sm text-emerald-700" : "text-sm text-destructive"}
        >
          {message.text}
        </p>
      )}
      <div>
        <h3 className="mb-1.5 text-sm font-semibold">{bt("quote.send.pdfs")}</h3>
        {pdfs.length === 0 ? (
          <p className="text-sm text-ink-muted">{bt("quote.send.none")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {pdfs.map((pdf) => (
              <li key={pdf.id}>
                <a href={pdf.href} className="font-medium text-brand-purple underline">
                  {pdf.label}
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-ink-muted">{bt("quote.send.hint")}</p>
      </div>
    </div>
  );
}
