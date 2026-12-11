import { Check } from "lucide-react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { phoneInText, whatsappHref } from "@/lib/shop";
import { quoteHref } from "@/components/site/nav-links";
import { Chip, containerClass, Eyebrow } from "./section";

export type HeroPhoto = { file: string; alt: string; width: number; height: number; label: string };

export async function Hero({ photos, whatsapp }: { photos: HeroPhoto[]; whatsapp: string }) {
  const t = await getTranslations("Home.hero");
  const points = [t("points.proof"), t("points.offset"), t("points.pickup")];

  return (
    <section
      className={cn(
        containerClass,
        "flex flex-wrap items-center gap-12 pt-12 pb-16 lg:pt-16 lg:pb-[72px]",
      )}
    >
      <div className="min-w-0 flex-[1_1_460px]">
        <Eyebrow className="mb-4">{t("eyebrow")}</Eyebrow>
        <h1 className="text-[38px] leading-[1.08] font-bold tracking-[-0.02em] sm:text-[46px] lg:text-[54px] lg:leading-[1.06]">
          {t("title")}
        </h1>
        <p className="mt-6 max-w-[540px] text-lg leading-relaxed text-ink-soft">{t("text")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild className="h-[52px] px-6 text-base font-semibold">
            <Link href="/produits">{t("configure")}</Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-[52px] border-2 border-brand-purple bg-white px-[22px] text-base font-semibold text-brand-purple hover:bg-purple-tint hover:text-brand-purple"
          >
            <Link href="/sur-mesure">{t("surMesure")}</Link>
          </Button>
        </div>
        <p className="mt-[18px] text-[15px] font-semibold text-brand-purple">
          <Link
            href={quoteHref}
            className="underline underline-offset-4 hover:text-brand-purple-dark"
          >
            {t("quote")}
          </Link>
          {" · "}
          <a
            href={whatsappHref(whatsapp)}
            className="underline underline-offset-4 hover:text-brand-purple-dark"
          >
            {t("whatsapp", { phone: phoneInText(whatsapp) })}
          </a>
        </p>
        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-ink-soft">
          {points.map((point) => (
            <li key={point} className="flex items-center gap-2">
              <Check
                className="size-[18px] shrink-0 text-brand-magenta"
                strokeWidth={2.4}
                aria-hidden
              />
              {point}
            </li>
          ))}
        </ul>
      </div>
      {photos.length > 0 && <HeroPhotos photos={photos} />}
    </section>
  );
}

// Mosaic on desktop (one tall photo, two stacked), a swipeable row on phones (docs/LANDING.md).
function HeroPhotos({ photos }: { photos: HeroPhoto[] }) {
  const tall = photos.length < 3;
  return (
    <div
      className={cn(
        "-mx-4 flex min-w-0 flex-[1_1_460px] snap-x snap-mandatory gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0",
        "lg:grid lg:grid-cols-2 lg:grid-rows-[236px_236px] lg:overflow-visible",
        photos.length === 1 && "lg:grid-cols-1",
      )}
    >
      {photos.map((photo, index) => (
        <figure
          key={photo.file}
          className={cn(
            "relative m-0 h-72 w-[74%] shrink-0 snap-start overflow-hidden rounded-2xl sm:w-[46%] lg:h-auto lg:w-auto",
            (index === 0 || tall) && "lg:row-span-2",
            photos.length === 1 && "w-full sm:w-full",
          )}
        >
          <Image
            src={photo.file}
            alt={photo.alt}
            fill
            priority={index === 0}
            sizes="(min-width: 1024px) 290px, 74vw"
            className="object-cover"
          />
          <figcaption className="absolute bottom-3 inset-s-3">
            <Chip className="bg-white text-ink">{photo.label}</Chip>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
