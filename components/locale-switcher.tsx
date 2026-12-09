"use client";

import { Fragment } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { getPathname, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export function LocaleSwitcher() {
  const t = useTranslations("LocaleSwitcher");
  const current = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")} className="flex items-center gap-1.5 text-sm">
      {routing.locales.map((locale, i) => (
        <Fragment key={locale}>
          {i > 0 && <span aria-hidden>·</span>}
          {/* Canonical URL (`/…` for French, `/ar/…` for Arabic). next-intl's Link would
              point at `/fr/…` and rely on a redirect that client navigation skips.
              No prefetch: see Link in i18n/navigation.tsx. */}
          <Link
            href={getPathname({ href: pathname, locale })}
            prefetch={false}
            lang={locale}
            aria-current={locale === current ? "true" : undefined}
            className="underline-offset-4 hover:underline aria-[current]:font-semibold aria-[current]:no-underline"
          >
            {t(locale)}
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
