import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { h2Class } from "./section";

const questions = ["files", "design", "custom", "proof", "delays", "payment", "delivery"] as const;

export async function Faq() {
  const t = await getTranslations("Home.faq");

  return (
    <section id="faq" className="scroll-mt-28 border-y bg-white">
      <div className="mx-auto max-w-[860px] px-4 py-16 sm:px-6 lg:py-20">
        <h2 className={`${h2Class} mb-7`}>{t("title")}</h2>
        {questions.map((key) => (
          <details key={key} className="group border-b py-[18px]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
              {t(`items.${key}.q`)}
              <Plus
                className="size-5 shrink-0 text-brand-magenta transition-transform group-open:rotate-45"
                aria-hidden
              />
            </summary>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{t(`items.${key}.a`)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
