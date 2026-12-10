import { Frame, Layers, Package, Printer, Sticker, Store } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { Link } from "@/i18n/navigation";
import { containerClass, h2Class, introClass, sectionClass } from "./section";

const services = [
  { key: "offset", href: "/impression", Icon: Layers },
  { key: "digital", href: "/impression", Icon: Printer },
  { key: "packaging", href: "/packaging", Icon: Package },
  { key: "largeFormat", href: "/grand-format", Icon: Frame },
  { key: "labels", href: "/etiquettes", Icon: Sticker },
  { key: "plv", href: "/produits/plv-presentoirs", Icon: Store },
] as const;

export async function Services() {
  const t = await getTranslations("Home.services");

  return (
    <section id="services" className="scroll-mt-28 border-y bg-white">
      <div className={cn(containerClass, sectionClass)}>
        <h2 className={h2Class}>{t("title")}</h2>
        <p className={cn(introClass, "mb-10")}>{t("text")}</p>
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {services.map(({ key, href, Icon }) => (
            <Link
              key={key}
              href={href}
              className="block rounded-xl border bg-paper p-4 text-ink transition-shadow hover:shadow-lg sm:p-6"
            >
              <Icon className="size-8 text-brand-purple sm:size-10" strokeWidth={1.6} aria-hidden />
              <h3 className="mt-3.5 mb-1.5 text-base font-semibold sm:text-[19px]">
                {t(`items.${key}.title`)}
              </h3>
              <p className="text-sm leading-normal text-ink-soft sm:text-[15px]">
                {t(`items.${key}.text`)}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
