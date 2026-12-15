"use client";

import { useState } from "react";
import {
  Box,
  ExternalLink,
  FileText,
  Images,
  LayoutDashboard,
  Menu,
  Package,
  ScrollText,
  Settings,
  ShoppingBag,
  Tags,
  UserCog,
  Users,
} from "lucide-react";
import { cn } from "cn";
import { SignOutButton } from "@/components/sign-out-button";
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
import { bt } from "@/lib/admin/i18n";

// Back-office menu: a sidebar from lg up, a sheet on phones (the shop checks requests from the
// workshop). Staff doesn't see the admin-only screens.

const items = [
  { key: "dashboard", href: "/admin", Icon: LayoutDashboard, adminOnly: false },
  { key: "quotes", href: "/admin/devis", Icon: FileText, adminOnly: false },
  { key: "orders", href: "/admin/commandes", Icon: ShoppingBag, adminOnly: false },
  { key: "customers", href: "/admin/clients", Icon: Users, adminOnly: false },
  { key: "portfolio", href: "/admin/realisations", Icon: Images, adminOnly: false },
  { key: "products", href: "/admin/produits", Icon: Package, adminOnly: true },
  { key: "prices", href: "/admin/prix", Icon: Tags, adminOnly: true },
  { key: "configurator", href: "/admin/configurateur", Icon: Box, adminOnly: true },
  { key: "journal", href: "/admin/journal", Icon: ScrollText, adminOnly: true },
  { key: "settings", href: "/admin/parametres", Icon: Settings, adminOnly: true },
  { key: "users", href: "/admin/utilisateurs", Icon: UserCog, adminOnly: true },
] as const;

type User = { name: string; role: string };

function Links({ admin, onNavigate }: { admin: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const current = (href: string) =>
    href === "/admin"
      ? pathname === "/admin"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <ul className="space-y-0.5">
      {items
        .filter((item) => admin || !item.adminOnly)
        .map(({ key, href, Icon }) => (
          <li key={key}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={current(href) ? "page" : undefined}
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium text-ink-soft hover:bg-purple-tint hover:text-ink aria-[current=page]:bg-purple-tint aria-[current=page]:text-brand-purple"
            >
              <Icon className="size-[18px] shrink-0" aria-hidden />
              {bt(`nav.${key}`)}
            </Link>
          </li>
        ))}
    </ul>
  );
}

function Footer({ user }: { user: User }) {
  return (
    <div className="space-y-3 border-t px-3 pt-4">
      <p className="text-sm text-ink-soft">
        {bt.rich("signedInAs", {
          name: user.name,
          b: (chunks) => <span className="font-semibold text-ink">{chunks}</span>,
        })}
        <span className="ms-2 inline-block rounded-full bg-purple-tint px-2 py-0.5 text-xs font-medium text-brand-purple">
          {bt(`role.${user.role as "admin" | "staff"}`)}
        </span>
      </p>
      <Link
        href="/"
        className="flex items-center gap-2 text-sm font-medium text-brand-purple hover:underline"
      >
        <ExternalLink className="size-4" aria-hidden />
        {bt("nav.site")}
      </Link>
      <SignOutButton />
    </div>
  );
}

export function AdminNav({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const admin = user.role === "admin";
  const brand = (
    <p className="font-heading text-lg font-bold text-brand-purple">
      {bt("brand")} <span className="text-sm font-medium text-ink-muted">{bt("subtitle")}</span>
    </p>
  );

  return (
    <>
      {/* Phones and tablets: a bar with the menu. */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b bg-white px-4 lg:hidden print:hidden">
        {brand}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="size-10">
              <Menu className="size-5" />
              <span className="sr-only">{bt("menu")}</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="start" closeLabel={bt("closeMenu")} className="w-[86%] gap-0">
            <SheetHeader className="pe-14">
              <SheetTitle>{brand}</SheetTitle>
              <SheetDescription className="sr-only">{bt("nav.label")}</SheetDescription>
            </SheetHeader>
            <nav aria-label={bt("nav.label")} className="flex-1 overflow-y-auto px-2 pb-4">
              <Links admin={admin} onNavigate={() => setOpen(false)} />
            </nav>
            <div className="pb-6">
              <Footer user={user} />
            </div>
          </SheetContent>
        </Sheet>
      </header>

      {/* Desktop: a fixed sidebar. */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e bg-white py-5 lg:flex print:hidden">
        <div className="px-5 pb-6">{brand}</div>
        <nav aria-label={bt("nav.label")} className={cn("flex-1 overflow-y-auto px-2")}>
          <Links admin={admin} />
        </nav>
        <Footer user={user} />
      </aside>
    </>
  );
}
