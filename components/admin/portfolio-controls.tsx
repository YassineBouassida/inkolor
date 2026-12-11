"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { bt } from "@/lib/admin/i18n";
import {
  movePortfolioItem,
  savePortfolioTexts,
  setPortfolioFlag,
  type PortfolioResult,
} from "@/lib/admin/portfolio-actions";

/** "Ajouter des photos": sends them one by one to /api/admin/portfolio. */
export function PortfolioUpload() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function upload(files: FileList) {
    setBusy(true);
    const failed: string[] = [];
    for (const file of [...files]) {
      setStatus(bt("portfolio.uploading", { name: file.name }));
      const data = new FormData();
      data.set("file", file);
      const response = await fetch("/api/admin/portfolio", { method: "POST", body: data }).catch(
        () => null,
      );
      if (!response?.ok) failed.push(bt("portfolio.uploadFailed", { name: file.name }));
    }
    setStatus(failed.length ? failed.join(" ") : null);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        ref={input}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp"
        tabIndex={-1}
        aria-hidden
        data-testid="portfolio-input"
        className="sr-only"
        onChange={(event) => {
          if (event.target.files?.length) void upload(event.target.files);
          event.target.value = "";
        }}
      />
      <Button
        type="button"
        disabled={busy}
        className="h-10 px-4"
        aria-describedby="portfolio-add-hint"
        onClick={() => input.current?.click()}
      >
        <ImagePlus className="size-4" aria-hidden />
        {bt("portfolio.add")}
      </Button>
      <p id="portfolio-add-hint" className="text-xs text-ink-muted">
        {bt("portfolio.addHint")}
      </p>
      {status && (
        <p role="status" className="w-full text-sm text-ink-soft">
          {status}
        </p>
      )}
    </div>
  );
}

function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<PortfolioResult>, onDone?: () => void) =>
    startTransition(async () => {
      let result: PortfolioResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: bt("portfolio.errors.failed") };
      }
      setError(result.ok ? null : result.error);
      if (result.ok) onDone?.();
      router.refresh();
    });
  return { run, pending, error };
}

export function PortfolioMove({ id, title }: { id: number; title: string }) {
  const { run, pending } = useAction();
  return (
    <div className="flex gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-9"
        disabled={pending}
        aria-label={bt("portfolio.up", { title })}
        onClick={() => run(() => movePortfolioItem(id, "up"))}
      >
        <ArrowUp className="size-4" aria-hidden />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-9"
        disabled={pending}
        aria-label={bt("portfolio.down", { title })}
        onClick={() => run(() => movePortfolioItem(id, "down"))}
      >
        <ArrowDown className="size-4" aria-hidden />
      </Button>
    </div>
  );
}

export function PortfolioFlag({
  id,
  flag,
  label,
  value,
}: {
  id: number;
  flag: "clientApproved" | "featured";
  label: string;
  value: boolean;
}) {
  const { run, pending } = useAction();
  const [checked, setChecked] = useState(value);
  return (
    <label className="flex items-center justify-between gap-3 text-[15px]">
      {label}
      <Switch
        checked={checked}
        disabled={pending}
        onCheckedChange={(next) => {
          setChecked(next);
          run(() => setPortfolioFlag(id, flag, next));
        }}
      />
    </label>
  );
}

export function PortfolioArchive({ id, archived }: { id: number; archived: boolean }) {
  const { run, pending } = useAction();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      className="h-10 px-4"
      onClick={() => run(() => setPortfolioFlag(id, "archived", !archived))}
    >
      {archived ? bt("portfolio.unarchive") : bt("portfolio.archive")}
    </Button>
  );
}

type Texts = {
  category: string;
  titleFr: string;
  titleAr: string;
  captionFr: string;
  captionAr: string;
  altFr: string;
  altAr: string;
  client: string;
};

export function PortfolioTextsForm({
  id,
  values,
  categories,
}: {
  id: number;
  values: Texts;
  categories: { slug: string; label: string }[];
}) {
  const { run, pending, error } = useAction();
  const [saved, setSaved] = useState(false);
  const field = (key: Exclude<keyof Texts, "category">, hint?: string) => {
    const fieldId = `portfolio-${key}`;
    return (
      <div className="space-y-1.5">
        <Label htmlFor={fieldId}>{bt(`portfolio.${key}`)}</Label>
        <Input
          id={fieldId}
          name={key}
          dir={key.endsWith("Ar") ? "rtl" : undefined}
          defaultValue={values[key]}
          aria-describedby={hint ? `${fieldId}-hint` : undefined}
          className="h-10"
        />
        {hint && (
          <p id={`${fieldId}-hint`} className="text-xs text-ink-muted">
            {hint}
          </p>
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
        const text = (key: keyof Texts) => String(data.get(key) ?? "");
        setSaved(false);
        run(
          () =>
            savePortfolioTexts(id, {
              category: text("category"),
              titleFr: text("titleFr"),
              titleAr: text("titleAr"),
              captionFr: text("captionFr"),
              captionAr: text("captionAr"),
              altFr: text("altFr"),
              altAr: text("altAr"),
              client: text("client"),
            }),
          () => setSaved(true),
        );
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="portfolio-category">{bt("portfolio.category")}</Label>
        <select
          id="portfolio-category"
          name="category"
          defaultValue={values.category}
          className="h-10 w-full rounded-lg border border-line-strong bg-white px-2.5 text-sm"
        >
          {categories.map((category) => (
            <option key={category.slug} value={category.slug}>
              {category.label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("titleFr")}
        {field("titleAr")}
        {field("captionFr")}
        {field("captionAr")}
        {field("altFr", bt("portfolio.altHint"))}
        {field("altAr")}
        {field("client", bt("portfolio.clientHint"))}
      </div>
      <Button type="submit" disabled={pending} className="h-10 px-5">
        {bt("save")}
      </Button>
      {(error || saved) && (
        <p
          role="status"
          className={error ? "text-sm text-destructive" : "text-sm text-emerald-700"}
        >
          {error ?? bt("saved")}
        </p>
      )}
    </form>
  );
}
