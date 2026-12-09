import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { localized } from "@/lib/localized";
import { formatPhone, telHref, whatsappHref, type ShopContact } from "@/lib/shop";
import { CmykStrip } from "./cmyk-strip";

// Footer colour: dark purple per docs/BRAND.md (the mockup uses #6C1878, PLAN.md open question 15).

const headingClass = "text-[13px] font-semibold tracking-[0.08em] text-on-purple-muted uppercase";
const linkClass = "text-white underline-offset-4 hover:underline";

export async function SiteFooter({
  contact,
  year,
  locale,
}: {
  contact: ShopContact;
  year: number;
  locale: string;
}) {
  const t = await getTranslations("Layout");

  const productLinks = [
    { href: "/packaging", label: t("footer.categories.packaging") },
    { href: "/grand-format", label: t("footer.categories.largeFormat") },
    { href: "/etiquettes", label: t("footer.categories.labels") },
    { href: "/impression", label: t("footer.categories.printing") },
    { href: "/sur-mesure", label: t("nav.surMesure") },
    { href: "/produits", label: t("allProducts") },
  ];
  const companyLinks = [
    { href: "/realisations", label: t("nav.portfolio") },
    { href: "/#atelier", label: t("nav.workshop") },
    { href: "/#faq", label: t("footer.faq") },
    { href: "/#contact", label: t("nav.contact") },
  ];

  return (
    <footer className="bg-brand-purple-dark text-white">
      <CmykStrip />
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-10 px-4 pt-14 pb-7 sm:px-6">
        <div className="min-w-0 flex-[1_1_260px]">
          <Link href="/" className="inline-block overflow-hidden rounded-xl">
            <Image
              src="/brand/logo-inkolors-purple.jpg"
              alt={t("homeLink")}
              width={150}
              height={150}
              className="size-28"
            />
          </Link>
          <p className="mt-4 max-w-72 text-sm leading-relaxed text-on-purple-muted">
            {t("footer.description")}
          </p>
        </div>
        <nav
          aria-label={t("footer.products")}
          className="flex flex-[0_1_200px] flex-col gap-2.5 text-sm"
        >
          <p className={headingClass}>{t("footer.products")}</p>
          {productLinks.map((link) => (
            <Link key={link.href} href={link.href} className={linkClass}>
              {link.label}
            </Link>
          ))}
        </nav>
        <nav
          aria-label={t("footer.company")}
          className="flex flex-[0_1_180px] flex-col gap-2.5 text-sm"
        >
          <p className={headingClass}>{t("footer.company")}</p>
          {companyLinks.map((link) => (
            <Link key={link.href} href={link.href} className={linkClass}>
              {link.label}
            </Link>
          ))}
        </nav>
        <address className="flex flex-[0_1_240px] flex-col gap-2.5 text-sm not-italic">
          <p className={headingClass}>{t("footer.contact")}</p>
          <p>
            {contact.phones.map((phone, i) => (
              <span key={phone}>
                {i > 0 && " · "}
                <a href={telHref(phone)} dir="ltr" className={linkClass}>
                  {formatPhone(phone)}
                </a>
              </span>
            ))}
          </p>
          <a href={whatsappHref(contact.whatsapp)} className={`${linkClass} underline`}>
            {t("whatsapp")}
          </a>
          <p>
            {contact.street ?? t("footer.streetPlaceholder")}
            <br />
            {t("footer.cityLine", {
              city: localized(contact.city, locale),
              postalCode: contact.postalCode,
            })}
          </p>
          <p>{contact.hours ? localized(contact.hours, locale) : t("footer.hoursPlaceholder")}</p>
          {contact.email && (
            <a href={`mailto:${contact.email}`} className={linkClass}>
              {contact.email}
            </a>
          )}
          {Object.entries(contact.social).map(([network, url]) => (
            <a key={network} href={url} className={`${linkClass} capitalize`}>
              {network}
            </a>
          ))}
        </address>
      </div>
      <div className="mx-auto flex max-w-[1200px] flex-wrap gap-x-6 gap-y-2 border-t border-white/20 px-4 pt-4 pb-7 text-[13px] text-on-purple-muted sm:px-6">
        <span>© {year} INK&apos;OLORS</span>
        <Link href="/mentions-legales" className="underline-offset-4 hover:underline">
          {t("footer.legal")}
        </Link>
        <Link href="/confidentialite" className="underline-offset-4 hover:underline">
          {t("footer.privacy")}
        </Link>
      </div>
    </footer>
  );
}
