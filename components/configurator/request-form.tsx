"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { FaceItem } from "@/components/box/box-artwork";
import {
  ContactFields,
  contactFromForm,
  useFocusFirstError,
} from "@/components/quote/contact-fields";
import { QuoteSent } from "@/components/quote/quote-sent";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadFile } from "@/lib/artwork/upload";
import type { Placement } from "@/lib/box/artwork";
import type { ContactField, ContactInput, QuoteResult } from "@/lib/quotes/actions";
import { whatsappHref } from "@/lib/shop";

// The last step of a configurator (docs/SUR-MESURE.md §3 step 7, §4 step 8, §5): contact,
// summary, "Envoyer ma demande de devis" or WhatsApp. Sending waits for the pictures still
// uploading, adds a PNG of the 3D view (an upload like the pictures), then the server action
// checks everything again (lib/quotes/configurator-actions.ts).

/** Renders the 3D view and returns it as a PNG data URL (from the viewer, once it exists). */
export type Snapshotter = () => string | null;

export type RequestPayload = {
  c: string;
  artwork: { face: string; uploadId: string; placement: Placement }[];
  snapshot: string | null;
  city: string;
  address: string;
  message: string;
  contact: ContactInput;
};

async function uploadSnapshot(take: Snapshotter | null) {
  try {
    const data = take?.();
    if (!data) return null;
    const blob = await (await fetch(data)).blob();
    const file = new File([blob], "apercu-3d.png", { type: "image/png" });
    return (await uploadFile(file, { purpose: "snapshot" })).id;
  } catch {
    // The request goes without it: the shop has the configuration and the dieline.
    return null;
  }
}

export function RequestForm({
  labels,
  address = false,
  summary,
  items,
  faces,
  encode,
  snapshotter,
  submit,
  whatsapp,
  whatsappMessage,
}: {
  labels: {
    city: string;
    address?: string;
    message: string;
    messagePlaceholder: string;
    send: string;
    whatsapp: string;
  };
  /** Ask for a delivery address (displays). */
  address?: boolean;
  summary: ReactNode;
  /** The pictures chosen, by face. */
  items: Partial<Record<string, FaceItem>>;
  /** The faces this configuration prints: only their pictures go with it. */
  faces: readonly string[];
  /** The configuration as its `?c=` text. */
  encode: () => string;
  snapshotter: Snapshotter | null;
  submit: (payload: RequestPayload) => Promise<QuoteResult>;
  whatsapp: string;
  whatsappMessage: () => string;
}) {
  const t = useTranslations("Configurator");
  const quote = useTranslations("Quote");
  const locale = useLocale();
  const id = useId();
  const [errors, setErrors] = useState<ContactField[]>([]);
  const formRef = useFocusFirstError(errors);
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState<Extract<QuoteResult, { ok: true }> | null>(null);
  const [pending, startTransition] = useTransition();
  const fieldClass = "h-11 border-line-strong bg-white px-3 text-base";
  const chosen = faces.flatMap((face) => {
    const item = items[face];
    return item ? [{ face, item }] : [];
  });

  function send(form: HTMLFormElement) {
    if (chosen.some(({ item }) => item.status === "uploading")) {
      setFailure(t("waitUploads"));
      return;
    }
    const data = new FormData(form);
    startTransition(async () => {
      const snapshot = await uploadSnapshot(snapshotter);
      let result: QuoteResult;
      try {
        result = await submit({
          c: encode(),
          // Files that didn't arrive stay out; the shop sees what was received.
          artwork: chosen.flatMap(({ face, item }) =>
            item.status === "done" && item.uploadId
              ? [{ face, uploadId: item.uploadId, placement: item.placement }]
              : [],
          ),
          snapshot,
          city: String(data.get("city") ?? ""),
          address: String(data.get("address") ?? ""),
          message: String(data.get("message") ?? ""),
          contact: contactFromForm(form, locale),
        });
      } catch {
        result = { ok: false, error: "server" };
      }
      if (result.ok) {
        setSent(result);
        setErrors([]);
        setFailure(null);
        return;
      }
      setErrors(result.error === "invalid" ? result.fields : []);
      setFailure(result.error === "configuration" ? t("changed") : quote(`errors.${result.error}`));
    });
  }

  if (sent) {
    return (
      <QuoteSent
        reference={sent.reference}
        email={sent.email}
        whatsappUrl={sent.whatsappUrl}
        onAnother={() => setSent(null)}
        className="border-0 p-0 sm:p-0"
      />
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      className="relative space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        send(event.currentTarget);
      }}
    >
      <ContactFields idPrefix={`${id}-contact`} errors={errors} company />
      <div className="flex flex-wrap gap-4">
        <div className="min-w-0 flex-[1_1_200px] space-y-1.5">
          <label htmlFor={`${id}-city`} className="block text-sm font-semibold">
            {labels.city}
          </label>
          <Input
            id={`${id}-city`}
            name="city"
            autoComplete="address-level2"
            maxLength={100}
            className={fieldClass}
          />
        </div>
        {address && (
          <div className="min-w-0 flex-[1_1_200px] space-y-1.5">
            <label htmlFor={`${id}-address`} className="block text-sm font-semibold">
              {labels.address}
            </label>
            <Input
              id={`${id}-address`}
              name="address"
              autoComplete="street-address"
              maxLength={300}
              className={fieldClass}
            />
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-message`} className="block text-sm font-semibold">
          {labels.message}
        </label>
        <textarea
          id={`${id}-message`}
          name="message"
          rows={4}
          maxLength={5000}
          placeholder={labels.messagePlaceholder}
          className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>

      {summary}

      {failure && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {failure}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-12 w-full text-base font-semibold">
        {pending ? t("sending") : labels.send}
      </Button>
      <a
        href={whatsappHref(whatsapp)}
        onClick={(event) => {
          event.currentTarget.href = whatsappHref(whatsapp, whatsappMessage());
        }}
        className="block text-center text-[15px] font-semibold text-brand-purple underline"
      >
        {labels.whatsapp}
      </a>
    </form>
  );
}
