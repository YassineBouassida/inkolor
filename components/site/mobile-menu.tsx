"use client";

import { useState } from "react";
import { ChevronDown, Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Link, usePathname } from "@/i18n/navigation";
import { isCurrent, navLinks, quoteHref, type NavCategory } from "./nav-links";

const rowClass =
  "flex min-h-12 items-center rounded-lg px-3 text-base font-medium text-ink hover:bg-purple-tint aria-[current=page]:text-brand-purple";

export function MobileMenu({ menu }: { menu: NavCategory[] }) {
  const t = useTranslations("Layout");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Links inside the sheet close it: the layout (and the sheet) stay mounted on navigation.
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" className="size-11 lg:hidden">
          <Menu className="size-5" />
          <span className="sr-only">{t("menu")}</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side="end"
        closeLabel={t("closeMenu")}
        className="w-[86%] gap-0 overflow-y-auto"
      >
        <SheetHeader className="pe-14">
          <SheetTitle className="text-lg font-semibold">{t("menu")}</SheetTitle>
          <SheetDescription className="sr-only">{t("nav.label")}</SheetDescription>
        </SheetHeader>
        <nav aria-label={t("nav.label")} className="flex flex-col gap-0.5 px-2 pb-4">
          <details className="group">
            <summary className={`${rowClass} cursor-pointer list-none justify-between`}>
              {t("nav.products")}
              <ChevronDown
                className="size-4 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-4 px-3 pt-1 pb-3">
              {menu.map((category) => (
                <div key={category.slug}>
                  <p className="mb-1 text-xs font-semibold tracking-wider text-brand-purple-mid uppercase">
                    {category.name}
                  </p>
                  <ul>
                    {category.products.map((product) => (
                      <li key={product.slug}>
                        <Link
                          href={`/produits/${product.slug}`}
                          onClick={close}
                          className="block py-2 text-[15px] text-ink-soft hover:text-brand-purple"
                        >
                          {product.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <Link
                href="/produits"
                onClick={close}
                className="inline-block font-semibold text-brand-purple"
              >
                {t("allProducts")}
              </Link>
            </div>
          </details>
          {navLinks.map((link) => (
            <Link
              key={link.key}
              href={link.href}
              onClick={close}
              aria-current={isCurrent(pathname, link.href) ? "page" : undefined}
              className={`${rowClass} ${"highlight" in link ? "font-semibold text-brand-purple" : ""}`}
            >
              {t(`nav.${link.key}`)}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t p-4">
          <Button asChild className="h-12 w-full text-base font-semibold">
            <Link href={quoteHref} onClick={close}>
              {t("quote")}
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
