"use client";

import { useEffect, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

// The header's cart link with its count. The count is in a readable cookie the cart's server
// actions keep up to date (lib/orders/cart.ts), so the cached header needs no request; the
// "ink:cart" event tells it to read again after an action.

export const cartChanged = () => window.dispatchEvent(new Event("ink:cart"));

/**
 * After an order: the cart is empty on the server. Cleared here rather than by the action, since
 * an action that sets a cookie re-renders the page, and the checkout would lose its "Commande
 * envoyée".
 */
export function cartEmptied() {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `ink_cart_n=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
  cartChanged();
}

function readCount() {
  const match = /(?:^|;\s*)ink_cart_n=(\d+)/.exec(document.cookie);
  return match ? Number(match[1]) : 0;
}

export function CartLink() {
  const t = useTranslations("Layout");
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(readCount());
    update();
    window.addEventListener("ink:cart", update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("ink:cart", update);
      window.removeEventListener("focus", update);
    };
  }, []);

  // Shown once something is in the cart: while every product is "Sur devis", there's no cart.
  if (count === 0) return null;
  return (
    <Link
      href="/panier"
      aria-label={t("cart", { count })}
      className="relative inline-flex size-12 items-center justify-center rounded-xl text-ink hover:bg-purple-tint hover:text-brand-purple"
    >
      <ShoppingBag className="size-6" aria-hidden />
      <span
        aria-hidden
        className="absolute inset-e-1 top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-cmyk-magenta px-1 text-xs leading-5 font-bold text-white"
      >
        {count}
      </span>
    </Link>
  );
}
