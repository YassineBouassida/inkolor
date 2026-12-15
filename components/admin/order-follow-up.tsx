"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { orderStatuses, paymentStatuses } from "@/db/schema";
import { bt } from "@/lib/admin/i18n";
import {
  setOrderArchived,
  updateOrderFollowUp,
  type OrderActionResult,
} from "@/lib/admin/order-actions";

const fieldClass =
  "w-full rounded-lg border border-line-strong bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Status = (typeof orderStatuses)[number];
type Payment = (typeof paymentStatuses)[number];

/** Status, payment status and internal notes of an order (P3.5), plus archiving. */
export function OrderFollowUp({
  id,
  status,
  paymentStatus,
  internalNotes,
  archived,
}: {
  id: number;
  status: Status;
  paymentStatus: Payment;
  internalNotes: string | null;
  archived: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<OrderActionResult>) {
    startTransition(async () => {
      let result: OrderActionResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: bt("orders.follow.errors.failed") };
      }
      setMessage(result.ok ? { ok: true, text: bt("saved") } : { ok: false, text: result.error });
      if (result.ok) router.refresh();
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          updateOrderFollowUp(id, {
            status: data.get("status") as Status,
            paymentStatus: data.get("paymentStatus") as Payment,
            internalNotes: String(data.get("internalNotes") ?? ""),
            notify: data.get("notify") === "on",
          }),
        );
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="order-status">{bt("orders.follow.status")}</Label>
        <select
          id="order-status"
          name="status"
          defaultValue={status}
          className={`${fieldClass} h-10`}
        >
          {orderStatuses.map((value) => (
            // "BAT envoyé" comes from sending a BAT.
            <option key={value} value={value} disabled={value === "proof_sent" && status !== value}>
              {bt(`orders.status.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="notify"
          defaultChecked
          className="mt-0.5 size-4 accent-brand-purple"
        />
        <span>
          {bt("orders.follow.notify")}
          <span className="block text-xs text-ink-muted">{bt("orders.follow.notifyHint")}</span>
        </span>
      </label>
      <div className="space-y-1.5">
        <Label htmlFor="order-payment">{bt("orders.follow.payment")}</Label>
        <select
          id="order-payment"
          name="paymentStatus"
          defaultValue={paymentStatus}
          className={`${fieldClass} h-10`}
        >
          {paymentStatuses.map((value) => (
            <option key={value} value={value}>
              {bt(`orders.paymentStatus.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="order-notes">{bt("orders.follow.notes")}</Label>
        <textarea
          id="order-notes"
          name="internalNotes"
          rows={3}
          maxLength={5000}
          defaultValue={internalNotes ?? ""}
          aria-describedby="order-notes-hint"
          className={`${fieldClass} resize-y py-2`}
        />
        <p id="order-notes-hint" className="text-xs text-ink-muted">
          {bt("orders.follow.notesHint")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending} className="h-10 px-5">
          {bt("save")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          className="h-10 px-4"
          onClick={() => run(() => setOrderArchived(id, !archived))}
        >
          {archived ? bt("orders.follow.unarchive") : bt("orders.follow.archive")}
        </Button>
      </div>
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
