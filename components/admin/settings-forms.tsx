"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bt } from "@/lib/admin/i18n";
import {
  saveOrderSettings,
  saveQuoteTexts,
  saveRecipients,
  saveShopContact,
  saveVatRate,
  type SettingsResult,
} from "@/lib/admin/settings-actions";

// The Paramètres sections: each is its own form, saved on its own.

const areaClass =
  "w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** Runs a save action, refreshes the page when it worked, and shows "Enregistré" or the errors. */
export function useSave() {
  const router = useRouter();
  const [result, setResult] = useState<SettingsResult | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<SettingsResult>) =>
    startTransition(async () => {
      let next: SettingsResult;
      try {
        next = await action();
      } catch {
        next = { ok: false, errors: [bt("saveFailed")] };
      }
      setResult(next);
      if (next.ok) router.refresh();
    });
  const feedback = result && (
    <div role="status" className="text-sm">
      {result.ok ? (
        <p className="text-emerald-700">{bt("saved")}</p>
      ) : (
        <ul className="list-disc space-y-0.5 ps-5 text-destructive">
          {result.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
  return { run, pending, feedback };
}

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

const text = (data: FormData, key: string) => String(data.get(key) ?? "");

export type ContactValues = {
  phones: string;
  whatsapp: string;
  street: string;
  cityFr: string;
  cityAr: string;
  postalCode: string;
  hoursFr: string;
  hoursAr: string;
  email: string;
  facebook: string;
  instagram: string;
  tiktok: string;
  linkedin: string;
};

export function ShopContactForm({ values }: { values: ContactValues }) {
  const { run, pending, feedback } = useSave();
  const input = (
    key: keyof ContactValues,
    options: { dir?: "ltr" | "rtl"; type?: string } = {},
  ) => (
    <Input
      id={`settings-${key}`}
      name={key}
      defaultValue={values[key]}
      dir={options.dir}
      type={options.type}
      className="h-10"
    />
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveShopContact(
            Object.fromEntries(
              Object.keys(values).map((key) => [key, text(data, key)]),
            ) as ContactValues,
          ),
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="settings-phones"
          label={bt("settings.contact.phones")}
          hint={bt("settings.contact.phonesHint")}
        >
          <textarea
            id="settings-phones"
            name="phones"
            rows={3}
            dir="ltr"
            defaultValue={values.phones}
            aria-describedby="settings-phones-hint"
            className={areaClass}
          />
        </Field>
        <Field id="settings-whatsapp" label={bt("settings.contact.whatsapp")}>
          {input("whatsapp", { dir: "ltr" })}
        </Field>
        <Field id="settings-street" label={bt("settings.contact.street")}>
          {input("street")}
        </Field>
        <Field id="settings-postalCode" label={bt("settings.contact.postalCode")}>
          {input("postalCode", { dir: "ltr" })}
        </Field>
        <Field id="settings-cityFr" label={bt("settings.contact.cityFr")}>
          {input("cityFr")}
        </Field>
        <Field id="settings-cityAr" label={bt("settings.contact.cityAr")}>
          {input("cityAr", { dir: "rtl" })}
        </Field>
        <Field id="settings-hoursFr" label={bt("settings.contact.hoursFr")}>
          {input("hoursFr")}
        </Field>
        <Field id="settings-hoursAr" label={bt("settings.contact.hoursAr")}>
          {input("hoursAr", { dir: "rtl" })}
        </Field>
        <Field id="settings-email" label={bt("settings.contact.email")}>
          {input("email", { dir: "ltr", type: "email" })}
        </Field>
      </div>
      <p className="text-xs text-ink-muted">{bt("settings.contact.socialHint")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["facebook", "instagram", "tiktok", "linkedin"] as const).map((network) => (
          <Field key={network} id={`settings-${network}`} label={bt(`settings.contact.${network}`)}>
            {input(network, { dir: "ltr", type: "url" })}
          </Field>
        ))}
      </div>
      <Button type="submit" disabled={pending} className="h-10 px-5">
        {bt("save")}
      </Button>
      {feedback}
    </form>
  );
}

export function VatForm({ percent }: { percent: string }) {
  const { run, pending, feedback } = useSave();
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => saveVatRate(text(new FormData(event.currentTarget), "vat")));
      }}
    >
      <Field id="settings-vat" label={bt("settings.vat.rate")} hint={bt("settings.vat.hint")}>
        <Input
          id="settings-vat"
          name="vat"
          defaultValue={percent}
          inputMode="decimal"
          dir="ltr"
          aria-describedby="settings-vat-hint"
          className="h-10 w-32"
        />
      </Field>
      <Button type="submit" disabled={pending} className="mb-5 h-10 px-5">
        {bt("save")}
      </Button>
      <div className="w-full">{feedback}</div>
    </form>
  );
}

export function RecipientsForm({ emails }: { emails: string }) {
  const { run, pending, feedback } = useSave();
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => saveRecipients(text(new FormData(event.currentTarget), "recipients")));
      }}
    >
      <Field
        id="settings-recipients"
        label={bt("settings.notifications.recipients")}
        hint={bt("settings.notifications.hint")}
      >
        <textarea
          id="settings-recipients"
          name="recipients"
          rows={3}
          dir="ltr"
          defaultValue={emails}
          aria-describedby="settings-recipients-hint"
          className={areaClass}
        />
      </Field>
      <Button type="submit" disabled={pending} className="h-10 px-5">
        {bt("save")}
      </Button>
      {feedback}
    </form>
  );
}

export type QuoteTextValues = {
  validityDays: string;
  delays: string;
  payment: string;
  conditions: string;
  footer: string;
};

export function QuoteTextsForm({ values }: { values: QuoteTextValues }) {
  const { run, pending, feedback } = useSave();
  const area = (
    key: Exclude<keyof QuoteTextValues, "validityDays">,
    rows: number,
    hint?: string,
  ) => (
    <Field id={`settings-quote-${key}`} label={bt(`settings.quote.${key}`)} hint={hint}>
      <textarea
        id={`settings-quote-${key}`}
        name={key}
        rows={rows}
        defaultValue={values[key]}
        placeholder={bt("settings.quote.placeholder")}
        aria-describedby={hint ? `settings-quote-${key}-hint` : undefined}
        className={areaClass}
      />
    </Field>
  );
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveQuoteTexts(
            Object.fromEntries(
              Object.keys(values).map((key) => [key, text(data, key)]),
            ) as QuoteTextValues,
          ),
        );
      }}
    >
      <Field id="settings-quote-validityDays" label={bt("settings.quote.validityDays")}>
        <Input
          id="settings-quote-validityDays"
          name="validityDays"
          defaultValue={values.validityDays}
          inputMode="numeric"
          dir="ltr"
          className="h-10 w-32"
        />
      </Field>
      {area("delays", 2)}
      {area("payment", 2)}
      {area("conditions", 4)}
      {area("footer", 2, bt("settings.quote.footerHint"))}
      <Button type="submit" disabled={pending} className="h-10 px-5">
        {bt("save")}
      </Button>
      {feedback}
    </form>
  );
}

export type OrderSettingValues = { deposit: string; transfer: string; d17: string };

/** What the checkout asks for and shows (P3.3): deposit, bank details, D17. */
export function OrderSettingsForm({ values }: { values: OrderSettingValues }) {
  const { run, pending, feedback } = useSave();
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveOrderSettings({
            deposit: text(data, "deposit"),
            transfer: text(data, "transfer"),
            d17: text(data, "d17"),
          }),
        );
      }}
    >
      <Field
        id="settings-orders-deposit"
        label={bt("settings.orders.deposit")}
        hint={bt("settings.orders.depositHint")}
      >
        <Input
          id="settings-orders-deposit"
          name="deposit"
          defaultValue={values.deposit}
          inputMode="decimal"
          dir="ltr"
          aria-describedby="settings-orders-deposit-hint"
          className="h-10 w-32"
        />
      </Field>
      <Field
        id="settings-orders-transfer"
        label={bt("settings.orders.transfer")}
        hint={bt("settings.orders.transferHint")}
      >
        <textarea
          id="settings-orders-transfer"
          name="transfer"
          rows={3}
          defaultValue={values.transfer}
          placeholder={bt("settings.orders.placeholder")}
          aria-describedby="settings-orders-transfer-hint"
          className={areaClass}
        />
      </Field>
      <Field
        id="settings-orders-d17"
        label={bt("settings.orders.d17")}
        hint={bt("settings.orders.d17Hint")}
      >
        <textarea
          id="settings-orders-d17"
          name="d17"
          rows={2}
          defaultValue={values.d17}
          placeholder={bt("settings.orders.placeholder")}
          aria-describedby="settings-orders-d17-hint"
          className={areaClass}
        />
      </Field>
      <Button type="submit" disabled={pending} className="h-10 px-5">
        {bt("save")}
      </Button>
      {feedback}
    </form>
  );
}
