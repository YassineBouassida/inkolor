import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { containerClass, Eyebrow, h2Class, sectionClass } from "./section";

const skills = ["offset", "digital", "cutting", "finishing"] as const;

export async function Workshop({
  photo,
}: {
  photo: { file: string; alt: string; width: number; height: number } | null;
}) {
  const t = await getTranslations("Home.workshop");

  return (
    <section
      id="atelier"
      className={cn(containerClass, sectionClass, "flex flex-wrap items-center gap-12")}
    >
      {photo && (
        <div className="relative h-[320px] min-w-0 flex-[1_1_380px] overflow-hidden rounded-2xl sm:h-[460px]">
          <Image
            src={photo.file}
            alt={photo.alt}
            fill
            sizes="(min-width: 1024px) 540px, 100vw"
            className="object-cover"
          />
        </div>
      )}
      <div className="min-w-0 flex-[1_1_460px]">
        <Eyebrow>{t("eyebrow")}</Eyebrow>
        <h2 className={h2Class}>{t("title")}</h2>
        <p className="mt-[18px] mb-6 text-[17px] leading-relaxed text-ink-soft">{t("text")}</p>
        <ul className="mb-6 grid grid-cols-2 gap-x-5 gap-y-2.5 text-[15px] font-medium">
          {skills.map((skill) => (
            <li key={skill}>{t(`skills.${skill}`)}</li>
          ))}
        </ul>
        {/* Visible placeholder until the shop sends its machine list (PLAN.md open question 5). */}
        <p className="rounded-lg border-[1.5px] border-dashed border-brand-pink px-4 py-3.5 text-sm text-brand-purple">
          {t("machines")}
        </p>
      </div>
    </section>
  );
}
