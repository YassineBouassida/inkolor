"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bt } from "@/lib/admin/i18n";
import { inviteUser, setUserActive, setUserRole, type UserResult } from "@/lib/admin/user-actions";

// Utilisateurs: the invitation form and the team list with role and access buttons.

type Member = { id: string; name: string; email: string; role: "admin" | "staff"; active: boolean };

function useRun() {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<UserResult>) =>
    startTransition(async () => {
      let result: UserResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: bt("users.errors.failed") };
      }
      setMessage(
        result.ok
          ? { ok: true, text: result.message ?? bt("saved") }
          : { ok: false, text: result.error },
      );
      if (result.ok) router.refresh();
    });
  const feedback = message && (
    <p
      role="status"
      className={message.ok ? "text-sm text-emerald-700" : "text-sm text-destructive"}
    >
      {message.text}
    </p>
  );
  return { run, pending, feedback };
}

export function InviteForm() {
  const { run, pending, feedback } = useRun();
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        run(async () => {
          const result = await inviteUser({
            name: String(data.get("name") ?? ""),
            email: String(data.get("email") ?? ""),
            role: data.get("role") === "admin" ? "admin" : "staff",
          });
          if (result.ok) form.reset();
          return result;
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_160px]">
        <div className="space-y-1.5">
          <Label htmlFor="invite-name">{bt("users.invite.name")}</Label>
          <Input id="invite-name" name="name" required maxLength={150} className="h-10" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="invite-email">{bt("users.invite.email")}</Label>
          <Input id="invite-email" name="email" type="email" required dir="ltr" className="h-10" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="invite-role">{bt("users.invite.role")}</Label>
          <select
            id="invite-role"
            name="role"
            defaultValue="staff"
            className="h-10 w-full rounded-lg border border-line-strong bg-white px-2.5 text-sm"
          >
            <option value="staff">{bt("role.staff")}</option>
            <option value="admin">{bt("role.admin")}</option>
          </select>
        </div>
      </div>
      <p className="text-xs text-ink-muted">{bt("users.invite.hint")}</p>
      <Button type="submit" disabled={pending} className="h-10 px-5">
        {bt("users.invite.submit")}
      </Button>
      {feedback}
    </form>
  );
}

export function TeamList({ members, currentId }: { members: Member[]; currentId: string }) {
  const { run, pending, feedback } = useRun();
  return (
    <div className="space-y-3">
      {feedback}
      <ul className="divide-y">
        {members.map((member) => {
          const self = member.id === currentId;
          return (
            <li
              key={member.id}
              aria-label={member.name}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {member.name}
                  {self && <span className="text-ink-muted"> ({bt("users.you")})</span>}
                </p>
                <p className="text-sm break-all text-ink-muted">{member.email}</p>
                <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-purple-tint px-2 py-0.5 font-medium text-brand-purple">
                    {bt(`role.${member.role}`)}
                  </span>
                  <span
                    className={
                      member.active
                        ? "rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800"
                        : "rounded-full bg-paper px-2 py-0.5 font-medium text-ink-muted"
                    }
                  >
                    {member.active ? bt("users.active") : bt("users.inactive")}
                  </span>
                </p>
              </div>
              {!self && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    className="h-9 px-3 text-sm"
                    onClick={() =>
                      run(() => setUserRole(member.id, member.role === "admin" ? "staff" : "admin"))
                    }
                  >
                    {member.role === "admin" ? bt("users.makeStaff") : bt("users.makeAdmin")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    className="h-9 px-3 text-sm"
                    onClick={() => run(() => setUserActive(member.id, !member.active))}
                  >
                    {member.active ? bt("users.deactivate") : bt("users.reactivate")}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
