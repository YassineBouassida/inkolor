"use client";

import { useState } from "react";
import { X } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { cn } from "cn";

export type GalleryItem = {
  file: string;
  width: number;
  height: number;
  alt: string;
  title: string;
  caption: string | null;
  category: string;
  categoryLabel: string;
};

/** Filter chips, a masonry grid with the photos' real proportions, and a full-size view. */
export function PortfolioGallery({
  items,
  categories,
}: {
  items: GalleryItem[];
  categories: { slug: string; label: string }[];
}) {
  const t = useTranslations("Home.portfolio");
  const [category, setCategory] = useState<string | null>(null);
  const [open, setOpen] = useState<GalleryItem | null>(null);
  const shown = category ? items.filter((item) => item.category === category) : items;
  // Chips only help when there is more than one category to choose from.
  const filters = categories.length > 1 ? [{ slug: null, label: t("all") }, ...categories] : [];

  return (
    <>
      {filters.length > 0 && (
        <div role="group" aria-label={t("filterLabel")} className="mb-7 flex flex-wrap gap-2">
          {filters.map((filter) => {
            const pressed = filter.slug === category;
            return (
              <button
                key={filter.slug ?? "all"}
                type="button"
                aria-pressed={pressed}
                onClick={() => setCategory(filter.slug)}
                className={cn(
                  "min-h-11 rounded-full border px-[18px] text-sm font-medium transition-colors",
                  pressed
                    ? "border-brand-purple bg-brand-purple text-white"
                    : "border-line-strong bg-white text-ink hover:border-brand-purple",
                )}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      )}
      <ul className="columns-2 gap-3 sm:gap-4 lg:columns-4">
        {shown.map((item) => (
          <li key={item.file} className="mb-3 break-inside-avoid sm:mb-4">
            <figure className="m-0 overflow-hidden rounded-xl border bg-paper">
              <button
                type="button"
                onClick={() => setOpen(item)}
                aria-label={t("open", { title: item.title })}
                className="block w-full cursor-zoom-in"
              >
                <Image
                  src={item.file}
                  alt={item.alt}
                  width={item.width}
                  height={item.height}
                  sizes="(min-width: 1024px) 290px, 50vw"
                  className="h-auto w-full"
                />
              </button>
              <figcaption className="px-4 pt-3 pb-3.5">
                <p className="text-[11px] font-semibold tracking-[0.08em] text-brand-purple-mid uppercase">
                  {item.categoryLabel}
                </p>
                <p className="mt-1 text-[15px] font-semibold">{item.title}</p>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>

      <Dialog.Root open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/80 data-open:animate-in data-open:fade-in-0" />
          <Dialog.Content className="fixed inset-0 z-50 m-auto flex h-fit max-h-[92vh] w-[min(92vw,900px)] flex-col overflow-hidden rounded-2xl bg-white shadow-lg outline-none">
            {open && (
              <>
                <div className="relative min-h-0 flex-1 bg-ink">
                  <Image
                    src={open.file}
                    alt={open.alt}
                    width={open.width}
                    height={open.height}
                    sizes="(min-width: 1024px) 900px, 92vw"
                    className="mx-auto max-h-[72vh] w-auto object-contain"
                  />
                </div>
                <div className="flex items-start justify-between gap-4 p-5">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.08em] text-brand-purple-mid uppercase">
                      {open.categoryLabel}
                    </p>
                    <Dialog.Title className="mt-1 text-lg font-semibold">{open.title}</Dialog.Title>
                    {open.caption ? (
                      <Dialog.Description className="mt-1 text-[15px] text-ink-soft">
                        {open.caption}
                      </Dialog.Description>
                    ) : (
                      <Dialog.Description className="sr-only">{open.alt}</Dialog.Description>
                    )}
                  </div>
                  <Dialog.Close className="grid size-11 shrink-0 place-items-center rounded-full border hover:bg-purple-tint">
                    <X className="size-5" aria-hidden />
                    <span className="sr-only">{t("close")}</span>
                  </Dialog.Close>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
