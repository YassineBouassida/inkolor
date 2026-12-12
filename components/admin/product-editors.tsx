"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { bt } from "@/lib/admin/i18n";
import {
  saveProductTexts,
  setProductEnabled,
  type ProductResult,
} from "@/lib/admin/product-actions";

/** Show or hide a product on the site. */
export function ProductToggle({
  id,
  name,
  enabled,
}: {
  id: number;
  name: string;
  enabled: boolean;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(enabled);
  const [pending, startTransition] = useTransition();
  return (
    <Switch
      checked={checked}
      disabled={pending}
      aria-label={checked ? bt("products.toggleOff", { name }) : bt("products.toggleOn", { name })}
      onCheckedChange={(next) =>
        startTransition(async () => {
          setChecked(next);
          let result: ProductResult;
          try {
            result = await setProductEnabled(id, next);
          } catch {
            result = { ok: false, error: bt("products.errors.failed") };
          }
          if (!result.ok) setChecked(!next);
          router.refresh();
        })
      }
    />
  );
}

export function ProductTextsForm({
  id,
  values,
}: {
  id: number;
  values: { nameFr: string; nameAr: string; summaryFr: string; summaryAr: string };
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const field = (key: keyof typeof values, rows?: number) => {
    const id = `product-${key}`;
    const dir = key.endsWith("Ar") ? "rtl" : undefined;
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id}>{bt(`products.${key}`)}</Label>
        {rows ? (
          <textarea
            id={id}
            name={key}
            rows={rows}
            dir={dir}
            defaultValue={values[key]}
            className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        ) : (
          <Input id={id} name={key} dir={dir} defaultValue={values[key]} className="h-10" />
        )}
      </div>
    );
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const text = (key: string) => String(data.get(key) ?? "");
        startTransition(async () => {
          let result: ProductResult;
          try {
            result = await saveProductTexts(id, {
              nameFr: text("nameFr"),
              nameAr: text("nameAr"),
              summaryFr: text("summaryFr"),
              summaryAr: text("summaryAr"),
            });
          } catch {
            result = { ok: false, error: bt("products.errors.failed") };
          }
          setMessage(
            result.ok ? { ok: true, text: bt("saved") } : { ok: false, text: result.error },
          );
          if (result.ok) router.refresh();
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {field("nameFr")}
        {field("nameAr")}
        {field("summaryFr", 3)}
        {field("summaryAr", 3)}
      </div>
      <Button type="submit" disabled={pending} className="h-10 px-5">
        {bt("save")}
      </Button>
      {message && (
        <p
          role="status"
          className={message.ok ? "text-sm text-emerald-700" : "text-sm text-destructive"}
        >
          {message.text}
        </p>
      )}
    </form>
  );
}
