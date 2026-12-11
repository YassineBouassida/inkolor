"use client";

import { useId, useRef, useState } from "react";
import { CircleAlert, CircleCheck, CircleX, FileUp, Info, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import type { ArtworkCheck, CheckLevel } from "@/lib/artwork/checks";
import type { ArtworkFacts } from "@/lib/artwork/facts";
import { releaseThumbnails, thumbnails } from "@/lib/artwork/thumbnails";
import { fileExtension } from "@/lib/storage/files";
import type { PreviewArtwork } from "./format-preview";

// The customer's print file(s) (docs/PRODUCT-FORMS.md §5): upload to private storage, first
// pages drawn in the format preview, and the server's checks as badges. Nothing here blocks the
// request: the shop checks every file and sends a proof (BAT).

export type ArtworkFile = {
  /** Local key, until the server gives an id. */
  key: string;
  id?: string;
  name: string;
  status: "uploading" | "done" | "failed";
  progress: number;
  facts?: ArtworkFacts;
  pages?: PreviewArtwork["pages"];
};

export const defaultArtworkAccept = ["pdf", "ai", "eps", "jpg", "png", "tiff"];
const maxFiles = 10;

/** PUT with progress (fetch can't report it), for files up to 200 MB. */
function put(url: string, file: File, onProgress: (percent: number) => void) {
  return new Promise<{ facts?: ArtworkFacts }>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.floor((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(String(request.status)));
        return;
      }
      try {
        resolve(request.responseText ? JSON.parse(request.responseText) : {});
      } catch {
        resolve({});
      }
    };
    request.onerror = () => reject(new Error("network"));
    request.send(file);
  });
}

const levelStyles: Record<CheckLevel, { className: string; Icon: typeof CircleCheck }> = {
  ok: { className: "bg-emerald-50 text-emerald-800 ring-emerald-600/30", Icon: CircleCheck },
  warn: { className: "bg-amber-50 text-amber-900 ring-amber-500/40", Icon: CircleAlert },
  error: { className: "bg-red-50 text-red-800 ring-red-600/30", Icon: CircleX },
  info: { className: "bg-paper text-ink-soft ring-line-strong", Icon: Info },
};

export function CheckBadge({ check }: { check: ArtworkCheck }) {
  const t = useTranslations("ProductForm.artwork");
  const { className, Icon } = levelStyles[check.level];
  return (
    <li
      data-level={check.level}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium ring-1",
        className,
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">{t(`levels.${check.level}`)} : </span>
      <bdi>{t(`checks.${check.code}`, check.params)}</bdi>
    </li>
  );
}

export function ArtworkField({
  files,
  setFiles,
  accept,
  optional,
  spec,
  checksFor,
  pages,
}: {
  files: ArtworkFile[];
  setFiles: (update: (files: ArtworkFile[]) => ArtworkFile[]) => void;
  accept: string[];
  optional: boolean;
  /** The size the file should be, in words, or null without a format. */
  spec: string | null;
  checksFor: (facts: ArtworkFacts) => ArtworkCheck[];
  /** One badge for all the files: their page count. */
  pages: ArtworkCheck | null;
}) {
  const t = useTranslations("ProductForm.artwork");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState("");
  const update = (key: string, change: Partial<ArtworkFile>) =>
    setFiles((current) =>
      current.map((file) => (file.key === key ? { ...file, ...change } : file)),
    );

  async function upload(file: File) {
    const key = crypto.randomUUID();
    const extension = fileExtension(file.name) ?? "";
    setFiles((current) => [...current, { key, name: file.name, status: "uploading", progress: 0 }]);
    setStatus(t("uploading", { name: file.name }));
    void thumbnails(file, extension).then((rendered) => update(key, { pages: rendered }));
    try {
      if (
        !accept.includes(extension === "jpeg" ? "jpg" : extension === "tif" ? "tiff" : extension)
      ) {
        throw new Error("type");
      }
      const created = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size, purpose: "artwork" }),
      });
      if (!created.ok) throw new Error(String(created.status));
      const { id: uploadId, upload: target } = (await created.json()) as {
        id: string;
        upload: { url: string };
      };
      const { facts } = await put(target.url, file, (progress) => update(key, { progress }));
      update(key, { id: uploadId, status: "done", progress: 100, facts });
      setStatus(t("uploaded", { name: file.name }));
    } catch (error) {
      update(key, { status: "failed" });
      setStatus(
        error instanceof Error && error.message === "type"
          ? t("wrongType", { name: file.name, formats: accept.join(", ").toUpperCase() })
          : t("failed", { name: file.name }),
      );
    }
  }

  function add(list: FileList | null) {
    const room = maxFiles - files.length;
    for (const file of [...(list ?? [])].slice(0, Math.max(0, room))) void upload(file);
  }

  function remove(file: ArtworkFile) {
    releaseThumbnails(file.pages);
    setFiles((current) => current.filter((item) => item.key !== file.key));
  }

  // Isolated (FSI … PDI) so the Latin list keeps its order inside an Arabic sentence.
  const formats = `⁨${accept.map((format) => format.toUpperCase()).join(", ")}⁩`;

  return (
    <div className="space-y-3" data-field="artwork">
      <div>
        <p id={`${id}-label`} className="text-sm font-semibold">
          {t("label")}
          {optional && <span className="font-normal text-ink-muted"> ({t("optional")})</span>}
        </p>
        {spec && (
          <p id={`${id}-spec`} className="mt-1 text-[13px] text-ink-muted">
            {spec}
          </p>
        )}
      </div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          add(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
          dragging ? "border-brand-purple bg-purple-tint" : "border-line-strong bg-paper",
        )}
      >
        <FileUp className="size-7 text-brand-purple" strokeWidth={1.5} aria-hidden />
        {/* The browser's own file button is in English: ours opens this hidden input. */}
        <input
          ref={input}
          type="file"
          multiple
          tabIndex={-1}
          aria-hidden
          data-testid="artwork-input"
          accept={accept.map((format) => `.${format}`).join(",")}
          disabled={files.length >= maxFiles}
          onChange={(event) => {
            add(event.target.files);
            event.target.value = "";
          }}
          className="sr-only"
        />
        <button
          type="button"
          aria-describedby={[`${id}-label`, spec && `${id}-spec`, `${id}-rules`]
            .filter(Boolean)
            .join(" ")}
          disabled={files.length >= maxFiles}
          onClick={() => input.current?.click()}
          className="h-10 rounded-lg bg-white px-4 text-sm font-semibold text-brand-purple ring-1 ring-brand-purple hover:bg-purple-tint disabled:opacity-50"
        >
          {t("add")}
        </button>
        <p className="text-[13px] text-ink-muted">{t("drop")}</p>
        <p id={`${id}-rules`} className="text-[13px] text-ink-muted">
          {t("rules", { formats })}
        </p>
      </div>
      <p role="status" className="sr-only">
        {status}
      </p>

      {files.length > 0 && (
        <ul className="space-y-3" aria-label={t("list")}>
          {files.map((file) => {
            const checks = file.facts ? checksFor(file.facts) : [];
            const thumbnail = file.pages?.[0];
            return (
              <li
                key={file.key}
                data-testid="artwork-file"
                className="flex gap-3 rounded-xl border bg-white p-3"
              >
                <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-md bg-paper ring-1 ring-line">
                  {thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local blob URL
                    <img
                      src={thumbnail.url}
                      alt=""
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] font-semibold text-ink-muted uppercase">
                      {fileExtension(file.name)}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-medium">
                      <bdi>{file.name}</bdi>
                    </p>
                    <button
                      type="button"
                      aria-label={t("remove", { name: file.name })}
                      onClick={() => remove(file)}
                      className="-mt-1 grid size-8 shrink-0 place-items-center rounded-full hover:bg-purple-tint"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                  {file.status === "uploading" && (
                    <div
                      role="progressbar"
                      aria-label={t("progress", { name: file.name })}
                      aria-valuenow={file.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-1.5 overflow-hidden rounded-full bg-purple-tint"
                    >
                      <div
                        className="h-full bg-brand-purple transition-[width]"
                        style={{ width: `${file.progress}%` }}
                      />
                    </div>
                  )}
                  {file.status === "failed" && (
                    <p className="text-[13px] text-destructive">{t("failedShort")}</p>
                  )}
                  {checks.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5" aria-label={t("checksLabel")}>
                      {checks.map((check) => (
                        <CheckBadge key={check.code} check={check} />
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {pages && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("pagesLabel")}>
          <CheckBadge check={pages} />
        </ul>
      )}
      {files.some((file) => file.facts) && (
        <p className="text-[13px] text-ink-muted">{t("never")}</p>
      )}
    </div>
  );
}
