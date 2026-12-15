"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/routing";
import { authClient } from "@/lib/auth-client";
import { magicLinkMinutes } from "@/lib/auth-constants";
import { localizedPath, loginPath, safeNextPath } from "@/lib/auth-paths";

type Status = "idle" | "sending" | "sent" | "error";

export function LoginForm() {
  const t = useTranslations("Login");
  const locale = useLocale() as Locale;
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  // Better Auth sends people back here with ?error=… when a link is expired or already used.
  const linkFailed = searchParams.has("error") && status === "idle";
  // Without ?next= (the site's "Mon compte"): the account, which links to the back office for the team.
  const next = safeNextPath(searchParams.get("next"), localizedPath(locale, "/compte"));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read the field itself: it may have been filled before React hydrated the page.
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setEmail(email);
    setStatus("sending");
    const { error } = await authClient.signIn.magicLink({
      email,
      callbackURL: next,
      errorCallbackURL: loginPath(locale, next),
      metadata: { locale },
    });
    setStatus(error ? "error" : "sent");
  }

  if (status === "sent") {
    return (
      <div className="space-y-4">
        {/* Focused as soon as it appears, so screen readers announce that the link was sent. */}
        <h2
          ref={(heading) => heading?.focus()}
          tabIndex={-1}
          className="text-xl font-semibold outline-none"
        >
          {t("sentTitle")}
        </h2>
        <p className="text-ink-soft">
          {t.rich("sentText", {
            email,
            minutes: magicLinkMinutes,
            b: (chunks) => (
              <bdi className="inline-block max-w-full font-medium break-all text-ink">{chunks}</bdi>
            ),
          })}
        </p>
        <Button variant="outline" className="h-11 px-5" onClick={() => setStatus("idle")}>
          {t("otherEmail")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <p className="text-ink-soft">{t("intro")}</p>
      {(linkFailed || status === "error") && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {linkFailed ? t("invalidLink") : t("error")}
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="login-email">{t("emailLabel")}</Label>
        <Input
          id="login-email"
          type="email"
          name="email"
          autoComplete="email"
          dir="ltr"
          required
          defaultValue={email}
          className="h-11 border-line-strong bg-white px-3.5 text-base"
        />
      </div>
      <Button
        type="submit"
        disabled={status === "sending"}
        className="h-12 w-full text-base font-semibold"
      >
        {status === "sending" ? t("sending") : t("submit")}
      </Button>
    </form>
  );
}
