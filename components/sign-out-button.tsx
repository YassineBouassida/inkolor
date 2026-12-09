"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/routing";
import { authClient } from "@/lib/auth-client";
import { loginPath } from "@/lib/auth-paths";

export function SignOutButton() {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    router.replace(loginPath(locale));
    router.refresh();
  }

  return (
    <Button variant="outline" className="h-11 px-5" disabled={pending} onClick={signOut}>
      {t("signOut")}
    </Button>
  );
}
