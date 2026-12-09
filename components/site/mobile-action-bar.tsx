import { FileText, MessageCircle, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { telHref, whatsappHref, type ShopContact } from "@/lib/shop";
import { quoteHref } from "./nav-links";

// Phones and small tablets only: the three things most visitors come for (docs/LANDING.md, Mobile).

const itemClass =
  "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold";

export async function MobileActionBar({ contact }: { contact: ShopContact }) {
  const t = await getTranslations("Layout.mobileBar");

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_rgb(0_0_0/.06)] lg:hidden"
    >
      <a href={telHref(contact.phones[0])} className={`${itemClass} text-ink`}>
        <Phone className="size-5 text-brand-purple" aria-hidden />
        {t("call")}
      </a>
      <a href={whatsappHref(contact.whatsapp)} className={`${itemClass} border-x text-ink`}>
        <MessageCircle className="size-5 text-brand-purple" aria-hidden />
        {t("whatsapp")}
      </a>
      <Link href={quoteHref} className={`${itemClass} bg-brand-purple text-white`}>
        <FileText className="size-5" aria-hidden />
        {t("quote")}
      </Link>
    </nav>
  );
}
