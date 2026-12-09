import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignOutButton } from "@/components/sign-out-button";
import type { Locale } from "@/i18n/routing";
import { canUseBackOffice } from "@/lib/roles";
import { requireSession } from "@/lib/session";

// Placeholder dashboard: proves the protection works. The real back office is P1.12.

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/admin">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Admin" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function AdminPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);

  return (
    <main className="flex-1 bg-paper px-4 py-10 sm:px-8">
      <div className="mx-auto w-full max-w-3xl">
        <Suspense fallback={null}>
          <Dashboard locale={locale as Locale} />
        </Suspense>
      </div>
    </main>
  );
}

async function Dashboard({ locale }: { locale: Locale }) {
  const { user } = await requireSession(locale, "/admin");
  const t = await getTranslations("Admin");
  const signedInAs = t.rich("signedInAs", {
    email: user.email,
    b: (chunks) => (
      <bdi className="inline-block max-w-full font-medium break-all text-ink">{chunks}</bdi>
    ),
  });

  if (!canUseBackOffice(user)) {
    return (
      <div className="space-y-4 rounded-xl border bg-card p-6 shadow-sm sm:p-8">
        <h1 className="text-3xl font-bold">{t("forbiddenTitle")}</h1>
        <p className="text-ink-soft">{t("forbiddenText")}</p>
        <p className="text-sm text-ink-muted">{signedInAs}</p>
        <SignOutButton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-widest text-brand-purple-mid uppercase">
            INK&apos;OLORS
          </p>
          <h1 className="text-3xl font-bold">{t("title")}</h1>
        </div>
        <SignOutButton />
      </header>
      <div className="space-y-3 rounded-xl border bg-card p-6 shadow-sm">
        <p className="text-ink-soft">
          {signedInAs}{" "}
          <span className="ms-1 inline-block rounded-full bg-purple-tint px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-brand-purple">
            {t(`role.${user.role ?? "customer"}`)}
          </span>
        </p>
        <p className="text-ink-soft">{t("comingSoon")}</p>
      </div>
    </div>
  );
}
