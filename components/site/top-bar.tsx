import { getLocale, getTranslations } from "next-intl/server";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Link } from "@/i18n/navigation";
import { localized } from "@/lib/localized";
import { formatPhone, telHref, whatsappHref, type ShopContact } from "@/lib/shop";

export async function TopBar({ contact }: { contact: ShopContact }) {
  const t = await getTranslations("Layout");
  const locale = await getLocale();
  const [firstPhone, ...otherPhones] = contact.phones;

  return (
    <div className="bg-brand-purple-dark text-[13px] text-white">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 py-2 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <a href={telHref(firstPhone)} className="underline-offset-4 hover:underline">
            {t("phone")} <bdi dir="ltr">{formatPhone(firstPhone)}</bdi>
          </a>
          {otherPhones.map((phone) => (
            <a
              key={phone}
              href={telHref(phone)}
              dir="ltr"
              className="hidden underline-offset-4 hover:underline sm:inline"
            >
              {formatPhone(phone)}
            </a>
          ))}
          <span className="hidden sm:inline">
            {localized(contact.city, locale)} {contact.postalCode}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/compte" className="underline-offset-4 hover:underline">
            {t("account")}
          </Link>
          <a href={whatsappHref(contact.whatsapp)} className="underline underline-offset-4">
            {t("whatsapp")}
          </a>
          <LocaleSwitcher />
        </div>
      </div>
    </div>
  );
}
