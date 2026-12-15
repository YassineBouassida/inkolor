"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { cartChanged } from "@/components/site/cart-link";
import { Button } from "@/components/ui/button";
import { removeFromCart } from "@/lib/orders/cart-actions";

/** "Retirer" on a cart line. */
export function RemoveButton({ id, name }: { id: number; name: string }) {
  const t = useTranslations("Cart");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      disabled={pending}
      aria-label={t("removeLabel", { name })}
      className="h-10 px-3 text-sm font-medium text-ink-soft hover:text-destructive"
      onClick={() =>
        startTransition(async () => {
          try {
            await removeFromCart(id);
          } finally {
            cartChanged();
            router.refresh();
          }
        })
      }
    >
      <Trash2 className="size-4" aria-hidden />
      {t("remove")}
    </Button>
  );
}
