import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { containerClass, h2Class, sectionClass } from "./section";

// Step numbers in the four process colours (docs/LANDING.md §6).
const steps = [
  { key: "configure", color: "bg-cmyk-cyan text-white" },
  { key: "file", color: "bg-cmyk-magenta text-white" },
  { key: "proof", color: "bg-cmyk-yellow text-ink" },
  { key: "receive", color: "bg-cmyk-key text-white" },
] as const;

export async function Steps() {
  const t = await getTranslations("Home.steps");

  return (
    <section className={cn(containerClass, sectionClass)}>
      <h2 className={cn(h2Class, "mb-10")}>{t("title")}</h2>
      <ol className="grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step.key}>
            <span
              aria-hidden
              className={cn(
                "flex size-11 items-center justify-center rounded-full font-heading text-xl font-bold",
                step.color,
              )}
            >
              {index + 1}
            </span>
            <h3 className="mt-4 mb-1.5 text-[19px] font-semibold">
              {t(`items.${step.key}.title`)}
            </h3>
            <p className="text-[15px] leading-relaxed text-ink-soft">
              {t(`items.${step.key}.text`)}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
