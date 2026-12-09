import { cn } from "cn";

// The four process colours, as a thin decorative strip (docs/BRAND.md: small touches only).
export function CmykStrip({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex h-1", className)}>
      <span className="flex-1 bg-cmyk-cyan" />
      <span className="flex-1 bg-cmyk-magenta" />
      <span className="flex-1 bg-cmyk-yellow" />
      <span className="flex-1 bg-cmyk-key" />
    </div>
  );
}
