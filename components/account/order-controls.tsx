"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Paperclip, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { cartChanged } from "@/components/site/cart-link";
import { Button } from "@/components/ui/button";
import { Link, useRouter as useLocaleRouter } from "@/i18n/navigation";
import {
  addOrderFiles,
  addPaymentProof,
  decideProof,
  reorder,
  type AccountResult,
  type ReorderResult,
} from "@/lib/account/actions";
import type { OrderAccess } from "@/lib/account/access";
import { uploadArtwork, uploadFile } from "@/lib/artwork/upload";
import { authClient } from "@/lib/auth-client";

// What the customer does on their order page (docs/PLAN.md P3.4). Every action goes with the
// page's access (its signed link, or nothing when signed in) and refreshes the page after.

const errorClass =
  "rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive";

function useAction() {
  const t = useTranslations("Account");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<AccountResult>, onDone?: () => void) =>
    startTransition(async () => {
      let result: AccountResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: "server" };
      }
      if (!result.ok) {
        const key = ["access", "closed", "comment"].includes(result.error)
          ? result.error
          : "server";
        setError(t(`errors.${key as "server"}`));
        return;
      }
      setError(null);
      onDone?.();
      router.refresh();
    });
  const message = error && (
    <p role="alert" className={errorClass}>
      {error}
    </p>
  );
  return { run, pending, message, setError };
}

/** "Valider le BAT" or "Demander une correction" (with what to fix). */
export function ProofDecision({
  orderId,
  proofId,
  access,
}: {
  orderId: number;
  proofId: number;
  access: OrderAccess;
}) {
  const t = useTranslations("Account.proof");
  const { run, pending, message } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState("");

  if (rejecting) {
    return (
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          run(() => decideProof(access, { orderId, proofId, decision: "reject", comment }));
        }}
      >
        <label htmlFor="proof-comment" className="block text-[15px] font-semibold">
          {t("commentLabel")}
        </label>
        <p id="proof-comment-hint" className="text-[13px] text-ink-muted">
          {t("commentHint")}
        </p>
        <textarea
          id="proof-comment"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          rows={3}
          maxLength={2000}
          required
          aria-describedby="proof-comment-hint"
          className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        {message}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending} className="h-12 px-6 text-base font-semibold">
            {t("sendReject")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-12 px-4 text-base font-semibold text-brand-purple underline underline-offset-4"
            onClick={() => setRejecting(false)}
          >
            {t("cancel")}
          </Button>
        </div>
      </form>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">{t("approveText")}</p>
      {message}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={pending}
          className="h-12 px-6 text-base font-semibold"
          onClick={() => run(() => decideProof(access, { orderId, proofId, decision: "approve" }))}
        >
          {t("approve")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          className="h-12 px-5 text-base font-semibold"
          onClick={() => setRejecting(true)}
        >
          {t("reject")}
        </Button>
      </div>
    </div>
  );
}

/** A file input behind a button: uploads, then hands the upload's id over. */
function UploadButton({
  label,
  accept,
  upload,
  onUploaded,
  testId,
}: {
  label: string;
  accept: string;
  upload: (file: File, onProgress: (percent: number) => void) => Promise<{ id: string }>;
  onUploaded: (id: string) => void;
  testId: string;
}) {
  const t = useTranslations("Account.files");
  const input = useRef<HTMLInputElement>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={percent !== null}
        className="h-10 px-4 text-sm font-medium"
        onClick={() => input.current?.click()}
      >
        <Paperclip className="size-4" aria-hidden />
        {percent !== null ? t("uploading", { percent }) : label}
      </Button>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        data-testid={testId}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setFailed(false);
          setPercent(0);
          try {
            const { id } = await upload(file, setPercent);
            onUploaded(id);
          } catch {
            setFailed(true);
          } finally {
            setPercent(null);
          }
        }}
      />
      {failed && (
        <span role="alert" className="text-sm text-destructive">
          {t("failed")}
        </span>
      )}
    </span>
  );
}

const artworkAccept = ".pdf,.ai,.eps,.jpg,.jpeg,.png,.tif,.tiff";

/** The order's print files: add one, or replace one (the old one stays with the shop). */
export function OrderFiles({
  orderId,
  access,
  files,
  open,
}: {
  orderId: number;
  access: OrderAccess;
  files: { id: string; name: string; replaced: boolean }[];
  open: boolean;
}) {
  const t = useTranslations("Account.files");
  const { run, message } = useAction();
  const upload = (file: File, onProgress: (percent: number) => void) =>
    uploadArtwork(file, onProgress);
  return (
    <div className="space-y-3">
      {files.length === 0 ? (
        <p className="text-sm text-ink-muted">{t("none")}</p>
      ) : (
        <ul className="space-y-2">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-sm"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 break-all">
                <FileText className="size-4 shrink-0 text-ink-muted" aria-hidden />
                <bdi className={file.replaced ? "text-ink-muted line-through" : undefined}>
                  {file.name}
                </bdi>
                {file.replaced && <span className="text-xs text-ink-muted">{t("replaced")}</span>}
              </span>
              {open && !file.replaced && (
                <UploadButton
                  label={t("replace")}
                  accept={artworkAccept}
                  upload={upload}
                  testId={`replace-${file.id}`}
                  onUploaded={(id) =>
                    run(() =>
                      addOrderFiles(access, { orderId, uploadIds: [id], replaces: file.id }),
                    )
                  }
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <UploadButton
          label={t("add")}
          accept={artworkAccept}
          upload={upload}
          testId="add-file"
          onUploaded={(id) => run(() => addOrderFiles(access, { orderId, uploadIds: [id] }))}
        />
      ) : (
        <p className="text-sm text-ink-muted">{t("closed")}</p>
      )}
      {message}
    </div>
  );
}

/** "Envoyer la preuve de paiement", for a transfer or D17 not yet paid. */
export function PaymentProofButton({ orderId, access }: { orderId: number; access: OrderAccess }) {
  const t = useTranslations("Account.payment");
  const { run, message } = useAction();
  return (
    <div className="space-y-2">
      <UploadButton
        label={t("sendProof")}
        accept=".pdf,.jpg,.jpeg,.png"
        upload={(file, onProgress) => uploadFile(file, { purpose: "payment_proof" }, onProgress)}
        testId="add-payment-proof"
        onUploaded={(uploadId) => run(() => addPaymentProof(access, { orderId, uploadId }))}
      />
      {message}
    </div>
  );
}

/** "Commander à nouveau": the lines back into the cart, then the cart. */
export function ReorderButton({ orderId, access }: { orderId: number; access: OrderAccess }) {
  const t = useTranslations("Account.reorder");
  const router = useLocaleRouter();
  const [note, setNote] = useState<string | null>(null);
  const [partial, setPartial] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        disabled={pending || partial}
        className="h-11 px-5 font-semibold"
        onClick={() =>
          startTransition(async () => {
            let result: ReorderResult;
            try {
              result = await reorder(access, orderId);
            } catch {
              result = { ok: false, error: "server" };
            }
            if (!result.ok) {
              setNote(t("failed"));
              return;
            }
            if (result.added === 0) {
              setNote(t("none"));
              return;
            }
            cartChanged();
            if (result.skipped === 0) {
              router.push("/panier");
              return;
            }
            // Some lines can't be ordered online any more: say so before the cart.
            setPartial(true);
            setNote(t("partial", { added: result.added, skipped: result.skipped }));
          })
        }
      >
        <RotateCcw className="size-4" aria-hidden />
        {t("button")}
      </Button>
      <p className="text-[13px] text-ink-muted">{t("hint")}</p>
      {note && (
        <p role="status" className="text-sm text-ink-soft">
          {note}{" "}
          {partial && (
            <Link href="/panier" className="font-medium text-brand-purple underline">
              {t("viewCart")}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

/** "Se déconnecter", on the account page. */
export function AccountSignOut() {
  const t = useTranslations("Account");
  const router = useLocaleRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      className="h-10 px-4"
      onClick={async () => {
        setPending(true);
        await authClient.signOut();
        router.replace("/");
        router.refresh();
      }}
    >
      {t("signOut")}
    </Button>
  );
}
