import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { CartLink } from "./cart-link";
import { CmykStrip } from "./cmyk-strip";
import { DesktopNav } from "./desktop-nav";
import { MobileMenu } from "./mobile-menu";
import { quoteHref, type NavCategory } from "./nav-links";

export async function SiteHeader({ menu }: { menu: NavCategory[] }) {
  const t = await getTranslations("Layout");

  return (
    <header className="sticky top-0 z-40 bg-white">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-2 sm:px-6 lg:py-3">
        {/* The JPG logo is square with white margins: show its middle band (docs/BRAND.md). */}
        <Link
          href="/"
          className="block h-14 w-40 shrink-0 overflow-hidden lg:h-[72px] lg:w-[200px]"
        >
          <Image
            src="/brand/logo-inkolors-light.jpg"
            alt={t("homeLink")}
            width={360}
            height={360}
            priority
            className="size-full object-cover object-[50%_48%]"
          />
        </Link>
        <DesktopNav menu={menu} />
        <div className="flex items-center gap-2">
          <CartLink />
          <Button
            asChild
            className="hidden h-12 px-5 text-[15px] font-semibold sm:inline-flex lg:h-[50px]"
          >
            <Link href={quoteHref}>{t("quote")}</Link>
          </Button>
          <MobileMenu menu={menu} />
        </div>
      </div>
      <CmykStrip />
    </header>
  );
}
