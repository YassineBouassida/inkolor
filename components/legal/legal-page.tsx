import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cn } from "cn";
import { containerClass } from "@/components/home/section";
import type { Locale } from "@/i18n/routing";
import { localized } from "@/lib/localized";
import { formatPhone, phoneInText } from "@/lib/shop";
import { getSiteData } from "@/lib/site-data";

// Mentions légales and Confidentialité: text from messages (Legal.*), the shop's details from the
// settings. What only the shop knows stays a visible "[À confirmer]" (PLAN.md, open questions).

export type LegalKind = "legalNotice" | "privacy";

const sections: Record<LegalKind, string[]> = {
  legalNotice: ["publisher", "contact", "hosting", "content"],
  privacy: ["data", "purpose", "files", "recipients", "retention", "cookies", "rights"],
};
const paths: Record<LegalKind, string> = {
  legalNotice: "/mentions-legales",
  privacy: "/confidentialite",
};
// Bump when the texts change.
const updated = new Date("2026-12-12T12:00:00Z");

export async function legalMetadata(kind: LegalKind, locale: string): Promise<Metadata> {
  const t = await getTranslations({ locale: locale as Locale, namespace: "Legal" });
  const path = paths[kind];
  return {
    title: { absolute: t(`${kind}.metaTitle`) },
    alternates: {
      canonical: locale === "fr" ? path : `/${locale}${path}`,
      languages: { fr: path, ar: `/ar${path}` },
    },
  };
}

export async function LegalPage({ kind, locale }: { kind: LegalKind; locale: string }) {
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Legal");
  const placeholders = await getTranslations("Home.contact");
  const { contact } = await getSiteData();
  const values = {
    city: localized(contact.city, locale),
    postalCode: contact.postalCode,
    street: contact.street ?? placeholders("streetPlaceholder"),
    phones: contact.phones.map(locale === "ar" ? phoneInText : formatPhone).join(" · "),
    email: contact.email ?? placeholders("hoursPlaceholder"),
  };
  const date = new Intl.DateTimeFormat(locale === "ar" ? "ar-TN" : "fr-FR", {
    dateStyle: "long",
    timeZone: "Africa/Tunis",
  }).format(updated);

  return (
    <article className={cn(containerClass, "max-w-[820px] py-10 lg:py-14")}>
      <h1 className="text-[32px] leading-tight font-bold sm:text-[40px]">{t(`${kind}.title`)}</h1>
      <p className="mt-2 text-sm text-ink-muted">{t("updated", { date })}</p>
      {sections[kind].map((key) => (
        <section key={key} className="mt-8">
          <h2 className="text-xl font-semibold">
            {t(`${kind}.sections.${key}.title` as "privacy.sections.data.title")}
          </h2>
          {t(`${kind}.sections.${key}.body` as "privacy.sections.data.body", values)
            .split("\n")
            .map((line) => (
              <p key={line} className="mt-2 leading-relaxed text-ink-soft">
                {line}
              </p>
            ))}
        </section>
      ))}
    </article>
  );
}
