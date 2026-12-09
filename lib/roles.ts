import type { roles } from "@/db/schema";

export type Role = (typeof roles)[number];

// Who may open /admin. Staff sees fewer screens than admin (docs/BACK-OFFICE.md).
const backOfficeRoles: readonly string[] = ["admin", "staff"] satisfies Role[];

export function canUseBackOffice(user: { role?: string | null; active?: boolean | null }) {
  return user.active !== false && backOfficeRoles.includes(user.role ?? "");
}
