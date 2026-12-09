"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { Link, usePathname } from "@/i18n/navigation";
import { isCurrent, navLinks, type NavCategory } from "./nav-links";

const linkClass =
  "inline-flex h-10 items-center rounded-lg px-3 text-[15px] font-medium text-ink transition-colors hover:bg-purple-tint hover:text-brand-purple aria-[current=page]:text-brand-purple";

export function DesktopNav({ menu }: { menu: NavCategory[] }) {
  const t = useTranslations("Layout");
  const pathname = usePathname();

  return (
    // `static`: the mega menu panel is placed against the header, not this nav.
    <NavigationMenu aria-label={t("nav.label")} className="static hidden lg:flex">
      <NavigationMenuList className="gap-0.5">
        <NavigationMenuItem>
          <NavigationMenuTrigger className="h-10 px-3 text-[15px] font-medium text-ink hover:bg-purple-tint hover:text-brand-purple data-open:bg-purple-tint data-open:text-brand-purple">
            {t("nav.products")}
          </NavigationMenuTrigger>
          <NavigationMenuContent>
            <div className="w-[min(calc(100vw-2rem),1120px)] p-6">
              <div className="grid grid-cols-4 gap-x-8 gap-y-6">
                {menu.map((category) => (
                  <div key={category.slug}>
                    <p className="mb-2 text-xs font-semibold tracking-wider text-brand-purple-mid uppercase">
                      {category.name}
                    </p>
                    <ul className="space-y-0.5">
                      {category.products.map((product) => (
                        <li key={product.slug}>
                          <NavigationMenuLink asChild>
                            <Link
                              href={`/produits/${product.slug}`}
                              className="-mx-2 block px-2 py-1.5 text-[15px] text-ink hover:text-brand-purple"
                            >
                              {product.name}
                            </Link>
                          </NavigationMenuLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
                <NavigationMenuLink asChild>
                  <Link href="/produits" className="font-semibold text-brand-purple">
                    {t("allProducts")}
                    <ArrowRight className="rtl:rotate-180" aria-hidden />
                  </Link>
                </NavigationMenuLink>
                <NavigationMenuLink asChild>
                  <Link
                    href="/sur-mesure"
                    className="flex-col items-start gap-0.5 rounded-xl bg-brand-purple px-5 py-3 text-white hover:bg-brand-purple-dark focus:bg-brand-purple-dark"
                  >
                    <span className="text-xs font-semibold tracking-wider text-on-purple-muted uppercase">
                      {t("promo.eyebrow")}
                    </span>
                    <span className="font-heading text-base font-semibold">
                      {t("promo.title")} · {t("promo.cta")}
                    </span>
                  </Link>
                </NavigationMenuLink>
              </div>
            </div>
          </NavigationMenuContent>
        </NavigationMenuItem>
        {navLinks.map((link) => (
          <NavigationMenuItem key={link.key}>
            <NavigationMenuLink asChild>
              <Link
                href={link.href}
                aria-current={isCurrent(pathname, link.href) ? "page" : undefined}
                className={`${linkClass} ${"highlight" in link ? "font-semibold text-brand-purple" : ""}`}
              >
                {t(`nav.${link.key}`)}
              </Link>
            </NavigationMenuLink>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}
