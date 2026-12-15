import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { SignOutButton } from "@/components/sign-out-button";
import { currentUser } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { loginPath } from "@/lib/auth-paths";
import { canUseBackOffice } from "@/lib/roles";

// The back office (docs/BACK-OFFICE.md), French only. This layout shows the menu; each page and
// server action still checks access itself (lib/admin/guard.ts).

export const metadata: Metadata = {
  title: bt("metaTitle"),
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-paper lg:flex-row print:bg-white">
      <Suspense fallback={<p className="p-8 text-ink-muted">{bt("loading")}</p>}>
        <Shell>{children}</Shell>
      </Suspense>
    </div>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect(loginPath("fr", "/admin"));

  if (!canUseBackOffice(user)) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-16">
        <div className="space-y-4 rounded-xl border bg-white p-6 sm:p-8">
          <h1 className="text-3xl font-bold">{bt("forbiddenTitle")}</h1>
          <p className="text-ink-soft">{bt("forbiddenText")}</p>
          <p className="text-sm text-ink-muted">{user.email}</p>
          <SignOutButton />
        </div>
      </main>
    );
  }

  return (
    <>
      <AdminNav user={{ name: user.name, role: user.role ?? "staff" }} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8 print:p-0">
        {children}
      </main>
    </>
  );
}
