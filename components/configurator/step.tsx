"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

// One step of a configurator (docs/SUR-MESURE.md §2): every step open on a large screen, as in
// the mockup; an accordion on phones, where "Continuer" opens the next one. Each configurator
// gives its current step through StepsContext (from its own store).

export const StepsContext = createContext<{
  step: number;
  setStep: (step: number) => void;
  total: number;
} | null>(null);

function useSteps() {
  const steps = useContext(StepsContext);
  if (!steps) throw new Error("Step outside StepsContext");
  return steps;
}

const desktopQuery = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Large screen (lg). Phones first on the server: the steps start as an accordion. */
export function useIsDesktop() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(desktopQuery).matches,
    () => false,
  );
}

/** Brings a step's top into sight under the sticky header and viewer (phones). */
export function scrollToStep(n: number) {
  requestAnimationFrame(() => {
    const step = document.getElementById(`step-${n}`);
    if (!step) return;
    const above = document.querySelector("[data-sticky-viewer]")?.getBoundingClientRect().bottom;
    const top = step.getBoundingClientRect().top - (above ?? 0) - 8;
    window.scrollBy({ top, behavior: "smooth" });
  });
}

export function Step({
  n,
  title,
  summary,
  children,
}: {
  n: number;
  title: string;
  /** The choice made, shown on a closed step (phones). */
  summary?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("Configurator");
  const { step: current, setStep, total } = useSteps();
  const desktop = useIsDesktop();
  const open = desktop || current === n;
  const number = (
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold",
        current === n ? "bg-brand-purple text-white" : "bg-purple-tint text-brand-purple",
      )}
    >
      {n}
    </span>
  );

  return (
    <section
      id={`step-${n}`}
      aria-labelledby={`step-${n}-title`}
      data-step={n}
      className="rounded-2xl border bg-white"
      // Working in a step makes it the current one (progress, "Étape n / 7").
      onFocusCapture={() => current !== n && setStep(n)}
      onPointerDownCapture={() => current !== n && setStep(n)}
    >
      <h2 id={`step-${n}-title`} className="text-lg font-semibold">
        {desktop ? (
          <span className="flex items-center gap-3 px-5 pt-5 pb-3">
            {number}
            {title}
          </span>
        ) : (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`step-${n}-body`}
            onClick={() => setStep(n)}
            className="flex w-full items-center gap-3 px-4 py-4 text-start"
          >
            {number}
            <span className="shrink-0">{title}</span>
            {!open && summary && (
              <span className="min-w-0 flex-1 truncate text-end text-sm font-normal text-ink-muted">
                {summary}
              </span>
            )}
            <ChevronDown
              className={cn("ms-auto size-5 shrink-0 text-ink-muted", open && "rotate-180")}
              aria-hidden
            />
          </button>
        )}
      </h2>
      <div id={`step-${n}-body`} hidden={!open} className="px-4 pb-5 lg:px-5">
        {children}
        {!desktop && n < total && (
          <Button
            type="button"
            className="mt-5 h-11 w-full text-base font-semibold"
            onClick={() => {
              setStep(n + 1);
              scrollToStep(n + 1);
            }}
          >
            {t("continue")}
          </Button>
        )}
      </div>
    </section>
  );
}
