import { cn } from "cn";

// Shared measurements of the home page sections (templates/ Accueil mockup).

export const containerClass = "mx-auto w-full max-w-[1200px] px-4 sm:px-6";
export const sectionClass = "scroll-mt-28 py-16 lg:py-20";
export const h2Class = "text-[30px] leading-[1.15] font-bold lg:text-[38px]";
export const introClass = "mt-3 max-w-[640px] text-[17px] text-ink-soft";

export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "mb-3.5 text-[13px] font-semibold tracking-widest text-brand-purple-mid uppercase",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** Small rounded label, e.g. "Sur devis" or a photo's category. */
export function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full bg-purple-tint px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-brand-purple",
        className,
      )}
    >
      {children}
    </span>
  );
}
