"use client";

import { useState } from "react";
import type { Catalog, Product } from "@/lib/forms/definition";
import type { FormValues } from "@/lib/forms/engine";
import type { PreviewArtwork } from "./format-preview";
import { ProductForm } from "./product-form";

/**
 * Dev only: the form, what it would send (validated values) once submitted, and a local image
 * to try the format preview with a file (the real artwork upload is P1.9).
 */
export function FormPreview({ product, catalog }: { product: Product; catalog: Catalog }) {
  const [sent, setSent] = useState<{ values: FormValues; quote: boolean } | null>(null);
  const [artwork, setArtwork] = useState<PreviewArtwork>();

  function tryImage(file: File | undefined) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () =>
      setArtwork({ pages: [{ url, width: image.naturalWidth, height: image.naturalHeight }] });
    image.src = url;
  }

  return (
    <div className="space-y-6">
      <label className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-brand-pink p-3 text-sm">
        Dev : essayer l&apos;aperçu avec une image
        <input
          type="file"
          accept="image/*"
          data-testid="try-artwork"
          onChange={(event) => tryImage(event.target.files?.[0])}
        />
      </label>
      <ProductForm
        product={product}
        catalog={catalog}
        artwork={artwork}
        onSubmit={(values, { quote }) => setSent({ values, quote })}
      />
      {sent && (
        <pre
          data-testid="sent-values"
          dir="ltr"
          className="overflow-x-auto rounded-xl bg-ink p-4 text-xs text-white"
        >
          {JSON.stringify(sent, null, 2)}
        </pre>
      )}
    </div>
  );
}
