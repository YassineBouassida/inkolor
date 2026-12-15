import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { Link } from "@/i18n/navigation";
import { Chip, containerClass } from "./section";

// Business priority (docs/LANDING.md §3b). The cards open the box and display configurators; the
// preview stays a still illustration (the 3D viewer is only loaded on the configurators' pages).

export async function SurMesureBand() {
  const t = await getTranslations("Home.surMesure");
  const cards = [
    { key: "boxes", title: t("boxes.title"), text: t("boxes.text"), href: "/sur-mesure/boites" },
    {
      key: "display",
      title: t("display.title"),
      text: t("display.text"),
      href: "/sur-mesure/presentoir",
    },
  ];

  return (
    <section id="sur-mesure" className="scroll-mt-28 bg-brand-purple text-white">
      <div className={cn(containerClass, "flex flex-wrap items-center gap-12 py-16 lg:py-20")}>
        <div className="min-w-0 flex-[1_1_440px]">
          <p className="mb-3.5 text-[13px] font-semibold tracking-widest text-on-purple-muted uppercase">
            {t("eyebrow")}
          </p>
          <h2 className="text-[32px] leading-[1.12] font-bold lg:text-[42px]">{t("title")}</h2>
          <p className="mt-5 text-[17px] leading-relaxed text-on-purple-muted">{t("text")}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            {cards.map((card) => (
              <Link
                key={card.key}
                href={card.href}
                className="flex flex-[1_1_200px] flex-col gap-1 rounded-xl bg-white px-[18px] py-4 text-ink hover:shadow-lg"
              >
                <strong className="text-[17px]">{card.title}</strong>
                <span className="text-[13px] text-ink-muted">{card.text}</span>
                <span className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-purple">
                  {t("open")}
                  <ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden />
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-5 text-[15px] font-semibold">
            <Link
              href="/sur-mesure#projet"
              className="inline-flex items-center gap-1.5 underline underline-offset-4"
            >
              {t("other")}
              <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
            </Link>
          </p>
        </div>
        <div className="min-w-0 flex-[1_1_480px] overflow-hidden rounded-[20px] bg-white text-ink">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <span className="text-sm font-semibold">{t("previewTitle")}</span>
          </div>
          <BoxIllustration label={t("previewLabel")} logo={t("logo")} />
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-sm">
            <span>{t("previewCaption")}</span>
            <Chip>{t("previewChip")}</Chip>
          </div>
        </div>
      </div>
    </section>
  );
}

// A kraft mailer box drawn with CSS transforms (same drawing as the mockup). Decoration only:
// the real 3D viewer comes with the configurators.
function BoxIllustration({ label, logo }: { label: string; logo: string }) {
  const face = (style: React.CSSProperties, withLogo = false) => (
    <div
      style={{
        position: "absolute",
        insetBlockStart: 0,
        insetInlineStart: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "inset 0 0 0 1px rgb(60 40 20 / 0.18)",
        ...style,
      }}
    >
      {withLogo && (
        <span className="rounded-lg border-2 border-dashed border-brand-magenta px-2 py-0.5 font-heading text-base font-bold tracking-[0.06em] text-brand-purple backface-hidden">
          {logo}
        </span>
      )}
    </div>
  );

  return (
    // Drawn left to right in both languages: it's a picture, not text.
    <div
      role="img"
      aria-label={label}
      dir="ltr"
      className="relative h-[300px] overflow-hidden bg-[#F6F2EE] perspective-distant sm:h-[340px]"
    >
      <div
        aria-hidden
        className="absolute top-[78%] inset-s-1/2 h-[54px] w-[380px] -translate-x-1/2 rounded-[50%] bg-[#E6DDD6]"
      />
      <div
        aria-hidden
        className="absolute top-[60%] inset-s-1/2 size-0 transform-3d"
        style={{ transform: "rotateX(-24deg) rotateY(-35deg)" }}
      >
        {face({
          width: 260,
          height: 196,
          marginLeft: -130,
          marginTop: -98,
          transform: "rotateX(-90deg) translateZ(39px)",
          background: "#A27C52",
        })}
        {face({
          width: 260,
          height: 78,
          marginLeft: -130,
          marginTop: -39,
          transform: "rotateY(180deg) translateZ(98px)",
          background: "#BC9366",
        })}
        {face({
          width: 196,
          height: 78,
          marginLeft: -98,
          marginTop: -39,
          transform: "rotateY(-90deg) translateZ(130px)",
          background: "#B0885C",
        })}
        {face({
          width: 196,
          height: 78,
          marginLeft: -98,
          marginTop: -39,
          transform: "rotateY(90deg) translateZ(130px)",
          background: "#B0885C",
        })}
        {face(
          {
            width: 260,
            height: 78,
            marginLeft: -130,
            marginTop: -39,
            transform: "translateZ(98px)",
            background: "#C79C6E",
          },
          true,
        )}
        {face(
          {
            width: 260,
            height: 196,
            marginLeft: -130,
            marginTop: -39,
            transformOrigin: "50% 0",
            transform: "translateZ(-98px) rotateX(55deg)",
            background: "#D6B086",
          },
          true,
        )}
      </div>
    </div>
  );
}
