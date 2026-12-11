import { cn } from "cn";
import type { quoteStatuses } from "@/db/schema";
import { bt } from "@/lib/admin/i18n";

// Small building blocks shared by the back-office screens.

export function PageHeader({
  title,
  children,
}: {
  title: React.ReactNode;
  /** Actions on the right (buttons, links). */
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Card({
  title,
  className,
  children,
}: {
  title?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={typeof title === "string" ? title : undefined}
      className={cn("rounded-xl border bg-white p-4 sm:p-5", className)}
    >
      {title && <h2 className="mb-3 text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

type Status = (typeof quoteStatuses)[number];

const statusStyles: Record<Status, string> = {
  new: "bg-cmyk-magenta/10 text-cmyk-magenta",
  studying: "bg-amber-50 text-amber-800",
  quote_sent: "bg-sky-50 text-sky-800",
  accepted: "bg-emerald-50 text-emerald-800",
  proof: "bg-purple-tint text-brand-purple",
  production: "bg-purple-tint text-brand-purple",
  delivered: "bg-emerald-50 text-emerald-800",
  refused: "bg-paper text-ink-muted",
  dropped: "bg-paper text-ink-muted",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        statusStyles[status],
      )}
    >
      {bt(`status.${status}`)}
    </span>
  );
}
