"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** "Imprimer": the browser's print dialog (the order sheet's own print styles apply). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" className="h-10 px-4" onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden />
      {label}
    </Button>
  );
}
