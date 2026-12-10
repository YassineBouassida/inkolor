import { getLocale, getTranslations } from "next-intl/server";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { localized } from "@/lib/localized";
import { formatPhone, telHref, whatsappHref, type ShopContact } from "@/lib/shop";
import { containerClass, h2Class, sectionClass } from "./section";

const fieldClass = "h-11 border-line-strong bg-white px-3 text-base";
const placeholderClass = "font-normal text-brand-purple-mid";

// docs/LANDING.md §11. The form only gets sent once quote requests exist (P1.10): until then its
// button is disabled and the note points to the phone and WhatsApp.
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

      <form
        aria-label={t("form.label")}
        className="flex min-w-0 flex-[1_1_460px] flex-col gap-4 self-start rounded-2xl border bg-white p-5 sm:p-7"
      >
        <div className="flex flex-wrap gap-4">
          <div className="flex flex-[1_1_180px] flex-col gap-1.5">
            <Label htmlFor="contact-name">{t("form.name")}</Label>
            <Input
              id="contact-name"
              name="name"
              autoComplete="name"
              required
              className={fieldClass}
            />
          </div>
          <div className="flex flex-[1_1_180px] flex-col gap-1.5">
            <Label htmlFor="contact-phone">{t("form.phone")}</Label>
            <Input
              id="contact-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              dir="ltr"
              required
              className={cn(fieldClass, "text-start rtl:text-end")}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="contact-product">{t("form.product")}</Label>
          <select
            id="contact-product"
            name="product"
            defaultValue=""
            className="h-11 rounded-lg border border-line-strong bg-white px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="" disabled>
              {t("form.productPlaceholder")}
            </option>
            {products.map((product) => (
              <option key={product.slug} value={product.slug}>
                {product.name}
              </option>
            ))}
            <option value="autre">{t("form.otherProduct")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="contact-message">{t("form.message")}</Label>
          <textarea
            id="contact-message"
            name="message"
            rows={4}
            className="resize-y rounded-lg border border-line-strong bg-white px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="contact-file">{t("form.file")}</Label>
          <input id="contact-file" name="file" type="file" className="text-sm" />
        </div>
        <Button
          type="submit"
          disabled
          aria-describedby="contact-not-yet"
          className="h-[50px] text-base font-semibold"
        >
          {t("form.submit")}
        </Button>
        <p id="contact-not-yet" className="text-sm text-ink-muted">
          {t("form.notYet")}
        </p>
      </form>
    </section>
  );
}
