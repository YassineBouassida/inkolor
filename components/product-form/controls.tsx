"use client";

import { useRef, useState } from "react";
import { FileUp, Minus, Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { Field, Option } from "@/lib/forms/definition";
import { customSize, type SizeValue } from "@/lib/forms/engine";

// One control per field type (docs/PRODUCT-FORMS.md §2). Labels and hints arrive already in the
// page's language; values are those the engine validates.

type Text = (value: { fr: string; ar?: string }) => string;

export type ControlProps<T> = {
  id: string;
  value: T | undefined;
  onChange: (value: T | undefined) => void;
  invalid: boolean;
  describedBy?: string;
  text: Text;
};

/** A radio or checkbox card (also used by the checkout). */
export const choiceClass =
  "flex cursor-pointer flex-col gap-0.5 rounded-lg border border-line-strong bg-white p-3 transition-colors hover:border-brand-purple has-checked:border-brand-purple has-checked:bg-purple-tint has-focus-visible:ring-3 has-focus-visible:ring-ring/50";
const inputClass = "h-11 border-line-strong bg-white px-3 text-base";

/** Label + hint + error around a control; a fieldset when the control is a group of choices. */
export function FieldShell({
  id,
  label,
  hint,
  required,
  error,
  group,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  error?: string;
  group?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("ProductForm");
  // <bdi>: seed texts not yet translated stay readable ("85 × 200 cm") on Arabic pages.
  const title = (
    <>
      <bdi>{label}</bdi>
      {required && (
        <span className="text-brand-magenta">
          <span aria-hidden> *</span>
          <span className="sr-only"> ({t("required")})</span>
        </span>
      )}
    </>
  );
  const notes = (
    <>
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </>
  );

  if (group) {
    return (
      <fieldset
        data-field={id}
        className="space-y-2"
        aria-describedby={describedByIds(id, hint, error)}
      >
        <legend className="mb-2 text-[15px] font-semibold">{title}</legend>
        {children}
        {notes}
      </fieldset>
    );
  }
  return (
    <div data-field={id} className="space-y-2">
      <Label htmlFor={id} className="text-[15px] font-semibold">
        {title}
      </Label>
      {children}
      {notes}
    </div>
  );
}

export function describedByIds(id: string, hint?: string, error?: string) {
  return [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
}

export function SelectControl({
  id,
  value,
  onChange,
  invalid,
  describedBy,
  text,
  options,
}: ControlProps<string> & { options: Option[] }) {
  const t = useTranslations("ProductForm");
  return (
    <Select value={value ?? ""} onValueChange={(next) => onChange(next || undefined)}>
      <SelectTrigger
        id={id}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="h-11! w-full border-line-strong bg-white text-base"
      >
        <SelectValue placeholder={t("select")} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className="py-2 text-base">
            <bdi>{text(option.label)}</bdi>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CardsControl({
  id,
  value,
  onChange,
  text,
  options,
}: ControlProps<string> & { options: Option[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((option) => (
        <label key={option.value} className={choiceClass}>
          <span className="flex items-center gap-2.5">
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="size-4 shrink-0 accent-brand-purple"
            />
            <bdi className="font-medium">{text(option.label)}</bdi>
          </span>
          {option.hint && (
            <bdi className="ps-6.5 text-[13px] text-ink-muted">{text(option.hint)}</bdi>
          )}
        </label>
      ))}
    </div>
  );
}

export function CheckboxesControl({
  value,
  onChange,
  text,
  options,
}: ControlProps<string[]> & { options: Option[] }) {
  const selected = value ?? [];
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((option) => (
        <label key={option.value} className={choiceClass}>
          <span className="flex items-center gap-2.5">
            <input
              type="checkbox"
              value={option.value}
              checked={selected.includes(option.value)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...selected, option.value]
                    : selected.filter((item) => item !== option.value),
                )
              }
              className="size-4 shrink-0 accent-brand-purple"
            />
            <bdi className="font-medium">{text(option.label)}</bdi>
          </span>
          {option.hint && (
            <bdi className="ps-6.5 text-[13px] text-ink-muted">{text(option.hint)}</bdi>
          )}
        </label>
      ))}
    </div>
  );
}

export function ToggleControl({ id, value, onChange, describedBy }: ControlProps<boolean>) {
  return (
    <Switch
      id={id}
      checked={value === true}
      onCheckedChange={(checked) => onChange(checked)}
      aria-describedby={describedBy}
    />
  );
}

function toNumber(raw: string) {
  if (raw.trim() === "") return undefined;
  const value = Number(raw.replace(",", "."));
  return Number.isFinite(value) ? value : undefined;
}

export function NumberControl({
  id,
  value,
  onChange,
  invalid,
  describedBy,
  min,
  max,
  step = 1,
  unit,
}: ControlProps<number> & { min: number; max: number; step?: number; unit?: string }) {
  const t = useTranslations("ProductForm");
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const button =
    "grid size-11 shrink-0 place-items-center rounded-lg border border-line-strong bg-white hover:bg-purple-tint disabled:opacity-40";
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={button}
        aria-label={t("decrease")}
        aria-controls={id}
        disabled={value !== undefined && value <= min}
        onClick={() => onChange(clamp((value ?? min) - step))}
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={value ?? ""}
        onChange={(event) => onChange(toNumber(event.target.value))}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(inputClass, "w-28 text-center")}
      />
      <button
        type="button"
        className={button}
        aria-label={t("increase")}
        aria-controls={id}
        disabled={value !== undefined && value >= max}
        onClick={() => onChange(clamp((value ?? min - step) + step))}
      >
        <Plus className="size-4" aria-hidden />
      </button>
      {unit && <span className="text-sm text-ink-muted">{unit}</span>}
    </div>
  );
}

export function TextControl({
  id,
  value,
  onChange,
  invalid,
  describedBy,
  multiline,
  maxLength,
}: ControlProps<string> & { multiline: boolean; maxLength?: number }) {
  const shared = {
    id,
    value: value ?? "",
    maxLength,
    "aria-invalid": invalid || undefined,
    "aria-describedby": describedBy,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
  };
  return multiline ? (
    <textarea
      {...shared}
      rows={4}
      className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
    />
  ) : (
    <Input {...shared} className={inputClass} />
  );
}

type SizeField = Extract<Field, { type: "size" }>;

/** Preset cards, plus "Format personnalisé" with W × H inputs. Values are stored in mm. */
export function SizeControl({
  id,
  value,
  onChange,
  text,
  field,
  errors,
}: ControlProps<SizeValue> & {
  field: SizeField;
  errors: { w?: string; h?: string };
}) {
  const t = useTranslations("ProductForm");
  const factor = field.unit === "cm" ? 10 : 1;
  const unit = t(`units.${field.unit}`);
  const custom = value?.preset === customSize;
  const show = (mm: number | undefined) => (mm === undefined ? "" : String(mm / factor));
  const fromInput = (raw: string) => {
    const number = toNumber(raw);
    return number === undefined ? undefined : number * factor;
  };
  const choose = (preset: string) => {
    const found = field.presets.find((p) => p.value === preset);
    if (found) onChange({ preset, wMm: found.w, hMm: found.h });
    else onChange({ preset: customSize, wMm: value?.wMm ?? 0, hMm: value?.hMm ?? 0 });
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {field.presets.map((preset) => (
          <label key={preset.value} className={choiceClass}>
            <span className="flex items-center gap-2.5">
              <input
                type="radio"
                name={id}
                checked={value?.preset === preset.value}
                onChange={() => choose(preset.value)}
                className="size-4 shrink-0 accent-brand-purple"
              />
              <bdi className="font-medium">{text(preset.label)}</bdi>
            </span>
          </label>
        ))}
        {field.allowCustom && (
          <label className={choiceClass}>
            <span className="flex items-center gap-2.5">
              <input
                type="radio"
                name={id}
                checked={custom}
                onChange={() => choose(customSize)}
                className="size-4 shrink-0 accent-brand-purple"
              />
              <span className="font-medium">{t("customSize")}</span>
            </span>
            {field.custom && (
              <span className="ps-6.5 text-[13px] text-ink-muted">
                {t("customSizeHint", {
                  minW: field.custom.minW / factor,
                  minH: field.custom.minH / factor,
                  maxW: field.custom.maxW / factor,
                  maxH: field.custom.maxH / factor,
                  unit,
                })}
              </span>
            )}
          </label>
        )}
      </div>
      {custom && (
        <div className="flex flex-wrap items-start gap-3">
          {(["w", "h"] as const).map((axis) => {
            const key = axis === "w" ? "wMm" : "hMm";
            const error = errors[axis];
            return (
              <div key={axis} className="w-36 space-y-1">
                <Label htmlFor={`${id}-${axis}`} className="text-sm">
                  {t(`axes.${axis}`)} ({unit})
                </Label>
                <Input
                  id={`${id}-${axis}`}
                  type="number"
                  inputMode="decimal"
                  dir="ltr"
                  value={show(value?.[key])}
                  onChange={(event) =>
                    onChange({
                      preset: customSize,
                      wMm: value?.wMm ?? 0,
                      hMm: value?.hMm ?? 0,
                      [key]: fromInput(event.target.value) ?? 0,
                    })
                  }
                  aria-invalid={!!error || undefined}
                  aria-describedby={error ? `${id}-${axis}-error` : undefined}
                  className={inputClass}
                />
                {error && (
                  <p id={`${id}-${axis}-error`} className="text-sm font-medium text-destructive">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type DimensionsField = Extract<Field, { type: "dimensions" }>;

export function DimensionsControl({
  id,
  value,
  onChange,
  field,
  errors,
}: ControlProps<Record<string, number>> & {
  field: DimensionsField;
  errors: Record<string, string | undefined>;
}) {
  const t = useTranslations("ProductForm");
  const unit = t(`units.${field.unit}`);
  return (
    <div className="flex flex-wrap items-start gap-3">
      {field.axes.map((axis) => {
        const error = errors[axis];
        return (
          <div key={axis} className="w-32 space-y-1">
            <Label htmlFor={`${id}-${axis}`} className="text-sm">
              {t(`axes.${axis}`)} ({unit})
            </Label>
            <Input
              id={`${id}-${axis}`}
              type="number"
              inputMode="decimal"
              dir="ltr"
              min={field.min}
              max={field.max}
              value={value?.[axis] ?? ""}
              onChange={(event) => {
                const next = { ...value };
                const number = toNumber(event.target.value);
                if (number === undefined) delete next[axis];
                else next[axis] = number;
                onChange(Object.keys(next).length ? next : undefined);
              }}
              aria-invalid={!!error || undefined}
              aria-describedby={error ? `${id}-${axis}-error` : undefined}
              className={inputClass}
            />
            {error && (
              <p id={`${id}-${axis}-error`} className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Tier chips (100, 250, 500…). Phase 3 will show a unit price under each chip. */
export function TiersControl({
  id,
  value,
  onChange,
  tiers,
  unit,
}: ControlProps<number> & {
  tiers: number[];
  unit: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {tiers.map((tier) => (
        <label
          key={tier}
          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-white px-4 font-medium transition-colors hover:border-brand-purple has-checked:border-brand-purple has-checked:bg-brand-purple has-checked:text-white has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name={id}
            checked={value === tier}
            onChange={() => onChange(tier)}
            className="sr-only"
          />
          <span dir="ltr">{tier.toLocaleString("fr-FR")}</span>
          <span className="text-sm opacity-80">{unit}</span>
        </label>
      ))}
    </div>
  );
}

type UploadedFile = { id: string; name: string };

/** Extra files (photos of a wall, a vehicle…): sent straight to private storage, ids kept. */
export function FilesControl({
  id,
  value,
  onChange,
  describedBy,
  accept,
  maxFiles,
  purpose = "photo",
}: ControlProps<string[]> & {
  accept: string[];
  maxFiles: number;
  /** `artwork` for print files (the server reads their facts), `photo` for the rest. */
  purpose?: "photo" | "artwork";
}) {
  const t = useTranslations("ProductForm.files");
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const ids = value ?? [];
  const shown = files.filter((file) => ids.includes(file.id));

  async function upload(list: FileList) {
    let next = [...ids];
    const added: UploadedFile[] = [];
    for (const file of [...list].slice(0, Math.max(0, maxFiles - ids.length))) {
      setStatus(t("uploading", { name: file.name }));
      try {
        const created = await fetch("/api/uploads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: file.name, size: file.size, purpose }),
        });
        if (!created.ok) throw new Error(String(created.status));
        const { id: uploadId, upload: target } = (await created.json()) as {
          id: string;
          upload: { method: string; url: string };
        };
        const sent = await fetch(target.url, { method: target.method, body: file });
        if (!sent.ok) throw new Error(String(sent.status));
        next = [...next, uploadId];
        added.push({ id: uploadId, name: file.name });
      } catch {
        setStatus(t("failed", { name: file.name }));
        setFiles((current) => [...current, ...added]);
        onChange(next);
        return;
      }
    }
    setFiles((current) => [...current, ...added]);
    onChange(next);
    setStatus(null);
  }

  return (
    <div className="space-y-2">
      {/* The browser's own file button is in English: the label and our button open this input. */}
      <input
        ref={input}
        type="file"
        tabIndex={-1}
        aria-hidden
        data-testid={`${id}-input`}
        multiple={maxFiles > 1}
        accept={accept.map((format) => `.${format}`).join(",")}
        disabled={ids.length >= maxFiles}
        onChange={(event) => {
          if (event.target.files?.length) void upload(event.target.files);
          event.target.value = "";
        }}
        className="sr-only"
      />
      <button
        id={id}
        type="button"
        disabled={ids.length >= maxFiles}
        aria-describedby={[describedBy, `${id}-rules`].filter(Boolean).join(" ")}
        onClick={() => input.current?.click()}
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-purple-tint px-4 text-sm font-semibold text-brand-purple hover:bg-purple-tint/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
      >
        <FileUp className="size-4" aria-hidden />
        {t("add")}
      </button>
      <p id={`${id}-rules`} className="text-[13px] text-ink-muted">
        {t("rules", {
          formats: `⁨${accept.map((format) => format.toUpperCase()).join(", ")}⁩`,
          max: maxFiles,
        })}
      </p>
      {status && (
        <p role="status" className="text-sm text-ink-soft">
          {status}
        </p>
      )}
      {shown.length > 0 && (
        <ul className="space-y-1">
          {shown.map((file) => (
            <li key={file.id} className="flex items-center gap-2 text-sm">
              <span className="truncate">{file.name}</span>
              <button
                type="button"
                aria-label={t("remove", { name: file.name })}
                onClick={() => onChange(ids.filter((item) => item !== file.id))}
                className="grid size-8 place-items-center rounded-full hover:bg-purple-tint"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
