"use client";

import { useState } from "react";
import type { Catalog, Product } from "@/lib/forms/definition";
import type { FormValues } from "@/lib/forms/engine";
import { ProductForm } from "./product-form";

/** Dev only: the form, and what it would send (validated values) once submitted. */
export function FormPreview({ product, catalog }: { product: Product; catalog: Catalog }) {
  const [sent, setSent] = useState<{ values: FormValues; quote: boolean } | null>(null);
  return (
    <div className="space-y-6">
      <ProductForm
        product={product}
        catalog={catalog}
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
