"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { quoteStatuses } from "@/db/schema";
import { bt } from "@/lib/admin/i18n";
import {
  setQuoteArchived,
  updateQuoteFollowUp,
  type ActionResult,
} from "@/lib/admin/quote-actions";

const fieldClass =
  "w-full rounded-lg border border-line-strong bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** Status, assignee and internal notes of a request, plus archiving. */
export function QuoteFollowUp({
  id,
  status,
  assignedTo,
  internalNotes,
  archived,
  team,
}: {
  id: number;
  status: (typeof quoteStatuses)[number];
  assignedTo: string | null;
  internalNotes: string | null;
  archived: boolean;
  team: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>) {
    startTransition(async () => {
      let result: ActionResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: "server" };
      }
      setMessage({ ok: result.ok, text: result.ok ? bt("saved") : bt("saveFailed") });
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
          updateQuoteFollowUp(id, {
            status: data.get("status") as (typeof quoteStatuses)[number],
            assignedTo: String(data.get("assignedTo") ?? "") || null,
            internalNotes: String(data.get("internalNotes") ?? ""),
          }),
        );
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="follow-status">{bt("quote.follow.status")}</Label>
        <select
          id="follow-status"
          name="status"
          defaultValue={status}
          className={`${fieldClass} h-10`}
        >
          {quoteStatuses.map((value) => (
            <option key={value} value={value}>
              {bt(`status.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="follow-assignee">{bt("quote.follow.assignee")}</Label>
        <select
          id="follow-assignee"
          name="assignedTo"
          defaultValue={assignedTo ?? ""}
          className={`${fieldClass} h-10`}
        >
          <option value="">{bt("quotes.unassigned")}</option>
          {team.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="follow-notes">{bt("quote.follow.notes")}</Label>
        <textarea
          id="follow-notes"
          name="internalNotes"
          rows={5}
          maxLength={10_000}
          defaultValue={internalNotes ?? ""}
          aria-describedby="follow-notes-hint"
          className={`${fieldClass} resize-y py-2`}
        />
        <p id="follow-notes-hint" className="text-xs text-ink-muted">
          {bt("quote.follow.notesHint")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} className="h-10 px-5">
          {bt("save")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          className="h-10 px-4"
          onClick={() => run(() => setQuoteArchived(id, !archived))}
        >
          {archived ? bt("quote.follow.unarchive") : bt("quote.follow.archive")}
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
