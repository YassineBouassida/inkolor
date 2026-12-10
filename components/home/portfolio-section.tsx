import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { Link } from "@/i18n/navigation";
import { PortfolioGallery, type GalleryItem } from "./portfolio-gallery";
import { containerClass, h2Class, introClass, sectionClass } from "./section";

/**
 * "Nos réalisations": public work (featured on the home page, one category elsewhere).
 * Hidden when there is none yet.
 */
export async function PortfolioSection({
  items,
  categories,
  title,
}: {
  items: GalleryItem[];
  categories: { slug: string; label: string }[];
  /** Replaces the home page's title and intro. */
  title?: string;
}) {
  if (items.length === 0) return null;
  const t = await getTranslations("Home.portfolio");
  const used = categories.filter((category) =>
    items.some((item) => item.category === category.slug),
  );

  return (
    <section id="realisations" className="scroll-mt-28 border-t bg-white">
      <div className={cn(containerClass, sectionClass)}>
        <h2 className={cn(h2Class, title && "mb-8")}>{title ?? t("title")}</h2>
        {!title && <p className={cn(introClass, "mb-6")}>{t("text")}</p>}
        <PortfolioGallery items={items} categories={used} />
        <p className="mt-7">
          <Link
            href="/realisations"
            className="inline-flex items-center gap-1.5 font-semibold text-brand-purple"
          >
            {t("seeAll")}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </p>
      </div>
    </section>
  );
}
