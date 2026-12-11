import { getLocale, getTranslations } from "next-intl/server";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { localized } from "@/lib/localized";
import { formatPhone, telHref, whatsappHref, type ShopContact } from "@/lib/shop";
import { ContactForm } from "./contact-form";
import { containerClass, h2Class, sectionClass } from "./section";

const placeholderClass = "font-normal text-brand-purple-mid";

// docs/LANDING.md §11: the shop's details next to the contact form.
export async function ContactSection({
  contact,
  products,
}: {
  contact: ShopContact;
  products: { slug: string; name: string }[];
}) {
  const t = await getTranslations("Home.contact");
  const locale = await getLocale();

  return (
    <section id="contact" className={cn(containerClass, sectionClass, "flex flex-wrap gap-12")}>
      <div className="min-w-0 flex-[1_1_380px]">
        <h2 className={h2Class}>{t("title")}</h2>
        <p className="mt-4 mb-8 text-[17px] leading-relaxed text-ink-soft">{t("text")}</p>
        <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-3.5 text-[15px]">
          <dt className="text-ink-muted">{t("phone")}</dt>
          <dd className="font-semibold">
            {contact.phones.map((phone, index) => (
              <span key={phone}>
                {index > 0 && " · "}
                <a href={telHref(phone)} dir="ltr" className="hover:text-brand-purple">
                  {formatPhone(phone)}
                </a>
              </span>
            ))}
          </dd>
          <dt className="text-ink-muted">{t("whatsapp")}</dt>
          <dd className="font-semibold">
            <a href={whatsappHref(contact.whatsapp)} dir="ltr" className="hover:text-brand-purple">
              {formatPhone(contact.whatsapp)}
            </a>
          </dd>
          <dt className="text-ink-muted">{t("address")}</dt>
          <dd className="font-semibold">
            {contact.street && <>{contact.street}, </>}
            {localized(contact.city, locale)} {contact.postalCode}{" "}
            {!contact.street && <span className={placeholderClass}>{t("streetPlaceholder")}</span>}
          </dd>
          <dt className="text-ink-muted">{t("hours")}</dt>
          <dd className={contact.hours ? "font-semibold" : placeholderClass}>
            {contact.hours ? localized(contact.hours, locale) : t("hoursPlaceholder")}
          </dd>
        </dl>
        <Button asChild className="mt-8 h-[52px] px-6 text-base font-semibold">
          <a href={whatsappHref(contact.whatsapp)}>{t("whatsappCta")}</a>
        </Button>
        {/* No map until the street address is confirmed (PLAN.md open question 2). */}
        <p className="mt-8 rounded-xl border-[1.5px] border-dashed border-brand-pink px-4 py-6 text-center text-sm text-brand-purple">
          {t("mapPlaceholder")}
        </p>
      </div>

      <ContactForm products={products} />
    </section>
  );
}
