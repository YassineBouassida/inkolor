import { asc, desc, inArray } from "drizzle-orm";
import { InviteForm, TeamList } from "@/components/admin/users-manager";
import { Card, PageHeader } from "@/components/admin/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";

// Utilisateurs (docs/BACK-OFFICE.md), admin only: the shop's team. Customer accounts aren't
// listed here (they come with Clients).

export default async function UsersPage() {
  const me = await requireBackOffice("/admin/utilisateurs", { adminOnly: true });
  const members = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
    })
    .from(users)
    .where(inArray(users.role, ["admin", "staff"]))
    .orderBy(desc(users.active), asc(users.name));

  return (
    <>
      <PageHeader title={bt("users.title")} />
      <div className="max-w-3xl space-y-4">
        <Card title={bt("users.invite.title")}>
          <InviteForm />
        </Card>
        <Card title={bt("users.title")}>
          <p className="mb-2 text-sm text-ink-muted">{bt("users.roleHint")}</p>
          <TeamList
            currentId={me.id}
            members={members.map((member) => ({
              ...member,
              role: member.role === "admin" ? "admin" : "staff",
            }))}
          />
        </Card>
      </div>
    </>
  );
}
