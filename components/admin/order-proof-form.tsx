"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { uploadFile } from "@/lib/artwork/upload";
import { bt } from "@/lib/admin/i18n";
import { sendProof, type OrderActionResult } from "@/lib/admin/order-actions";

/** "Envoyer un BAT": the file (PDF or image) and a note, emailed to the customer (P3.4). */
export function OrderProofForm({ orderId }: { orderId: number }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const file = data.get("file");
        if (!(file instanceof File) || file.size === 0) {
          setMessage({ ok: false, text: bt("orders.proofs.errors.file") });
          return;
        }
        startTransition(async () => {
          let result: OrderActionResult;
          try {
            setPercent(0);
            const { id } = await uploadFile(file, { purpose: "bat" }, setPercent);
            result = await sendProof({
              orderId,
              uploadId: id,
              note: String(data.get("note") ?? ""),
            });
          } catch {
            result = { ok: false, error: bt("orders.proofs.errors.failed") };
          }
          setPercent(null);
          setMessage(
            result.ok
              ? { ok: true, text: bt("orders.proofs.sent") }
              : { ok: false, text: result.error },
          );
          if (result.ok) {
            form.reset();
            router.refresh();
          }
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`proof-file-${orderId}`}>{bt("orders.proofs.file")}</Label>
        <input
          id={`proof-file-${orderId}`}
          name="file"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          className="block w-full text-sm file:me-3 file:rounded-lg file:border file:border-line-strong file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`proof-note-${orderId}`}>{bt("orders.proofs.note")}</Label>
        <textarea
          id={`proof-note-${orderId}`}
          name="note"
          rows={2}
          maxLength={2000}
          className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>
      <Button type="submit" disabled={pending} className="h-10 px-4">
        {percent !== null ? bt("orders.proofs.uploading", { percent }) : bt("orders.proofs.send")}
      </Button>
      {message && (
        <p
          role="status"
          className={message.ok ? "text-sm text-emerald-700" : "text-sm text-destructive"}
        >
          {message.text}
        </p>
      )}
    </form>
  );
}
