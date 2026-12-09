import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LoginForm } from "@/components/login-form";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/connexion">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Login" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function LoginPage({ params }: PageProps<"/[locale]/connexion">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Login");

  return (
    <main className="flex flex-1 items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <Link href="/" className="mx-auto block w-fit">
          <Image
            src="/brand/logo-inkolors-light.jpg"
            alt="INK'OLORS"
            width={112}
            height={112}
            className="rounded-xl"
            priority
          />
        </Link>
        <div className="space-y-5 rounded-xl border bg-card p-6 shadow-sm sm:p-8">
          <h1 className="text-3xl font-bold">{t("title")}</h1>
          {/* The form reads ?next= and ?error= from the URL. */}
          <Suspense fallback={<div className="min-h-56" />}>
            <LoginForm />
          </Suspense>
        </div>
        <p className="text-center text-sm">
          <Link href="/" className="text-ink-soft underline-offset-4 hover:underline">
            {t("backHome")}
          </Link>
        </p>
      </div>
    </main>
  );
}
