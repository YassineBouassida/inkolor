import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { Link } from "@/i18n/navigation";
import { Chip, containerClass, h2Class, introClass, sectionClass } from "./section";

// docs/LANDING.md §4. The shape is a small picture of the format (sizes from the mockup).
// Every product says "Sur devis" until the shop enters prices (Phase 3): never invent a price.
export const popularProducts = [
  { slug: "cartes-de-visite", w: 102, h: 66, radius: "6px" },
  { slug: "flyers", w: 70, h: 99, radius: "3px" },
  { slug: "stickers-etiquettes", w: 84, h: 84, radius: "50%" },
  { slug: "affiches", w: 74, h: 104, radius: "2px" },
  { slug: "roll-up", w: 40, h: 112, radius: "2px" },
  { slug: "brochures-catalogues", w: 74, h: 104, radius: "2px 7px 7px 2px" },
  { slug: "menus-restaurant", w: 56, h: 108, radius: "4px" },
  { slug: "baches-banderoles", w: 150, h: 50, radius: "2px" },
] as const;

export async function PopularProducts({ names }: { names: Map<string, string> }) {
  const t = await getTranslations("Home.products");
  const products = popularProducts.filter((product) => names.has(product.slug));

  return (
    <section id="produits" className={cn(containerClass, sectionClass)}>
      <div className="mb-9 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className={h2Class}>{t("title")}</h2>
          <p className={introClass}>{t("text")}</p>
        </div>
        <Link
          href="/produits"
          className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand-purple"
        >
          {t("all")}
          <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {products.map((product) => (
          <li key={product.slug}>
            <Link
              href={`/produits/${product.slug}`}
              className="group block h-full overflow-hidden rounded-xl border bg-white text-ink transition-shadow hover:shadow-lg"
            >
              <div
                className="flex h-[120px] items-center justify-center bg-purple-tint sm:h-[150px]"
                aria-hidden
              >
                <div
                  className="max-w-[80%] bg-white shadow-lg outline-1 -outline-offset-[6px] outline-brand-pink outline-dashed"
                  style={{ width: product.w, height: product.h, borderRadius: product.radius }}
                />
              </div>
              <div className="p-4 sm:px-[18px] sm:pb-[18px]">
                <h3 className="text-base font-semibold sm:text-[17px]">
                  {names.get(product.slug)}
                </h3>
                <p className="mt-1.5 mb-3.5 text-[13px] leading-normal text-ink-muted">
                  {t(`meta.${product.slug}`)}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Chip>{t("onQuote")}</Chip>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-purple">
                    {t("configure")}
                    <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                  </span>
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
