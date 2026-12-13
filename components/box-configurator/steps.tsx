"use client";

import { useId, useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { BoxArtwork, type BoxArtworkState } from "@/components/box/box-artwork";
import { boards } from "@/components/box/box-mesh";
import { ContactFields } from "@/components/quote/contact-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { thickness, whiteAvailable, type BoardColor } from "@/lib/box-config/config";
import { boardPrice, printPrice, withVat } from "@/lib/box-config/price";
import { boxModels } from "@/lib/box/models";
import type { Face } from "@/lib/box/types";
import { localized } from "@/lib/localized";
import { whatsappHref } from "@/lib/shop";
import { dimsText, priceText } from "./format";
import { Summary } from "./price";
import { Step } from "@/components/configurator/step";
import { useConfigurator, useModel } from "./store";

// Steps 2–7 of the box configurator (docs/SUR-MESURE.md §3). Step 1 is in size-step.tsx.

const faceOrder: Face[] = ["top", "front", "back", "left", "right", "bottom", "inside-top"];

const cardClass = (checked: boolean, disabled = false) =>
  cn(
    "relative flex cursor-pointer gap-3 rounded-xl border p-3 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand-purple",
    checked
      ? "border-brand-purple bg-purple-tint ring-1 ring-brand-purple"
      : "border-line hover:border-line-strong",
    disabled && "cursor-not-allowed opacity-55 hover:border-line",
  );

export function QuantityStep() {
  const t = useTranslations("BoxConfigurator.steps.quantity");
  const tc = useTranslations("BoxConfigurator");
  const id = useId();
  const model = useModel();
  const qty = useConfigurator((state) => state.config.qty);
  const update = useConfigurator((state) => state.update);
  const step = model.qty.step;
  // Typed freely; rounded up to whole packs when the field is left.
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    if (typed !== null) update({ qty: Number(typed) });
    setTyped(null);
  };

  return (
    <Step n={2} title={t("title")} summary={tc("chips.pieces", { count: qty })}>
      <label htmlFor={`${id}-qty`} className="sr-only">
        {t("label")}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label={t("less")}
            disabled={qty <= step}
            onClick={() => update({ qty: qty - step })}
          >
            <Minus className="size-4" aria-hidden />
          </Button>
          <Input
            id={`${id}-qty`}
            type="number"
            inputMode="numeric"
            min={step}
            step={step}
            value={typed ?? String(qty)}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
              }
            }}
            aria-describedby={`${id}-packs`}
            className="h-11 w-28 border-line-strong bg-white text-center text-lg font-semibold"
            dir="ltr"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label={t("more")}
            onClick={() => update({ qty: qty + step })}
          >
            <Plus className="size-4" aria-hidden />
          </Button>
        </div>
        <p id={`${id}-packs`} className="text-sm text-ink-soft">
          {t("packs", { packs: qty / step, step })}
        </p>
      </div>
      {qty < model.qty.recommended && (
        <p className="mt-2 text-[13px] text-ink-muted">
          {t("recommended", { count: model.qty.recommended })}
        </p>
      )}
    </Step>
  );
}

export function BoardStep() {
  const t = useTranslations("BoxConfigurator.steps.board");
  const tc = useTranslations("BoxConfigurator");
  const id = useId();
  const model = useModel();
  const config = useConfigurator((state) => state.config);
  const settings = useConfigurator((state) => state.settings);
  const update = useConfigurator((state) => state.update);
  // Grades come from the catalogue: one added in the back office shows its id until named here.
  const gradeName = (grade: string) => {
    const key = `grades.${grade}` as "grades.simple-cannelure";
    return t.has(key) ? t(key) : grade;
  };

  return (
    <Step
      n={3}
      title={t("title")}
      summary={`${t(`colors.${config.board}`)}${model.boardGrades.length > 1 ? ` · ${gradeName(config.grade)}` : ""}`}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("colour")}</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {model.boardColors.map((color: BoardColor) => {
            const available = color === "brun" || whiteAvailable(model, config.size);
            const price = boardPrice(model, config, color);
            return (
              <label key={color} className={cardClass(config.board === color, !available)}>
                <input
                  type="radio"
                  name={`${id}-board`}
                  checked={config.board === color}
                  disabled={!available}
                  onChange={() => update({ board: color })}
                  className="sr-only"
                />
                <span
                  aria-hidden
                  className="size-9 shrink-0 rounded-md ring-1 ring-black/10"
                  style={{ backgroundColor: boards[color].outside }}
                />
                <span className="flex flex-col">
                  <span className="font-semibold">{t(`colors.${color}`)}</span>
                  <span className="text-ink-soft">
                    {!available
                      ? t("notWhite")
                      : settings.showPrices && price !== null
                        ? tc("steps.size.perPiece", {
                            price: priceText(withVat(price, settings.vatBasisPoints)),
                          })
                        : tc("onQuote")}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {model.boardGrades.length > 1 && (
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-semibold">{t("grade")}</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {model.boardGrades.map((grade) => (
              <label key={grade} className={cardClass(config.grade === grade)}>
                <input
                  type="radio"
                  name={`${id}-grade`}
                  checked={config.grade === grade}
                  onChange={() => update({ grade })}
                  className="sr-only"
                />
                <span className="flex flex-col">
                  <span className="font-semibold">{gradeName(grade)}</span>
                  <span className="text-ink-soft">
                    {t("thickness", { mm: thickness(model, grade) })}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </Step>
  );
}

export function ZonesStep() {
  const t = useTranslations("BoxConfigurator.steps.zones");
  const tc = useTranslations("BoxConfigurator");
  const ta = useTranslations("BoxArtwork");
  const model = useModel();
  const zones = useConfigurator((state) => state.config.zones);
  const update = useConfigurator((state) => state.update);
  const active = useConfigurator((state) => state.active);
  const setActive = useConfigurator((state) => state.setActive);
  const faces = faceOrder.filter((face) => model.faces.includes(face));
  const groups = [
    { side: "outside", faces: faces.filter((face) => face !== "inside-top") },
    { side: "inside", faces: faces.filter((face) => face === "inside-top") },
  ] as const;

  function toggle(face: Face, on: boolean) {
    update({ zones: on ? [...zones, face] : zones.filter((zone) => zone !== face) });
    if (!on && active === face) setActive(null);
  }

  return (
    <Step n={4} title={t("title")} summary={tc("chips.faces", { count: zones.length })}>
      <p className="text-sm text-ink-soft">{t("intro")}</p>
      {groups
        .filter((group) => group.faces.length > 0)
        .map((group) => (
          <fieldset key={group.side} className="mt-3">
            <legend className="mb-1.5 text-sm font-semibold text-ink-soft">{ta(group.side)}</legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
              {group.faces.map((face) => (
                <label key={face} className="flex min-h-10 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={zones.includes(face)}
                    onChange={(event) => toggle(face, event.target.checked)}
                    className="size-4.5 accent-brand-purple"
                  />
                  <span className="text-[15px]">{ta(`faces.${face}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
    </Step>
  );
}

export function PrintStep() {
  const t = useTranslations("BoxConfigurator.steps.print");
  const tc = useTranslations("BoxConfigurator");
  const locale = useLocale();
  const id = useId();
  const config = useConfigurator((state) => state.config);
  const settings = useConfigurator((state) => state.settings);
  const update = useConfigurator((state) => state.update);
  const none = config.zones.length === 0;
  const chosen = settings.printTypes.find((type) => type.id === config.print);

  return (
    <Step n={5} title={t("title")} summary={chosen ? localized(chosen.label, locale) : undefined}>
      {none && <p className="mb-3 text-sm text-ink-muted">{t("needZone")}</p>}
      <fieldset disabled={none}>
        <legend className="sr-only">{t("title")}</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {settings.printTypes.map((type) => {
            const perPiece = printPrice(settings, config, type.id);
            const price =
              settings.showPrices && perPiece !== null
                ? t("perPiece", { price: priceText(withVat(perPiece, settings.vatBasisPoints)) })
                : tc("onQuote");
            return (
              <label key={type.id} className={cardClass(config.print === type.id, none)}>
                <input
                  type="radio"
                  name={`${id}-print`}
                  checked={config.print === type.id}
                  onChange={() => update({ print: type.id })}
                  className="sr-only"
                />
                <span className="flex flex-col">
                  <span className="font-semibold">{localized(type.label, locale)}</span>
                  <span className="text-[13px] text-ink-soft">
                    {type.hint ? `${localized(type.hint, locale)} · ${price}` : price}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </Step>
  );
}

export function ArtworkStep() {
  const t = useTranslations("BoxConfigurator.steps.artwork");
  const config = useConfigurator((state) => state.config);
  const model = useModel();
  const items = useConfigurator((state) => state.items);
  const setItems = useConfigurator((state) => state.setItems);
  const update = useConfigurator((state) => state.update);
  const active = useConfigurator((state) => state.active);
  const setActive = useConfigurator((state) => state.setActive);
  const geometry = boxModels[config.model];
  const dims = useMemo(
    () => ({ ...config.size, t: thickness(model, config.grade) }),
    [config.size, model, config.grade],
  );
  const value: BoxArtworkState = { zones: config.zones, items };
  const uploaded = config.zones.filter((face) => items[face]).length;

  return (
    <Step
      n={6}
      title={t("title")}
      summary={uploaded > 0 ? `${uploaded} / ${config.zones.length}` : undefined}
    >
      <p className="mb-3 text-sm text-ink-soft">{t("intro")}</p>
      {geometry && (
        <BoxArtwork
          model={geometry}
          dims={dims}
          colors={boards[config.board]}
          value={value}
          onChange={(change) =>
            setItems((current) => change({ zones: config.zones, items: current }).items)
          }
          active={active}
          onActiveChange={setActive}
          mode="files"
        />
      )}
      <label className="mt-4 flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={config.design}
          onChange={(event) => update({ design: event.target.checked })}
          className="mt-0.5 size-4.5 shrink-0 accent-brand-purple"
        />
        <span className="text-[15px]">
          {t("design")}
          {config.design && (
            <span className="block text-[13px] text-ink-muted">{t("designNote")}</span>
          )}
        </span>
      </label>
      {uploaded > 0 && <p className="mt-3 text-xs text-ink-muted">{t("local")}</p>}
    </Step>
  );
}

export function ContactStep({ whatsapp }: { whatsapp: string }) {
  const t = useTranslations("BoxConfigurator.steps.contact");
  const tc = useTranslations("BoxConfigurator");
  const tb = useTranslations("BoxConfigurator.steps.board");
  const locale = useLocale();
  const id = useId();
  const model = useModel();
  const config = useConfigurator((state) => state.config);
  const settings = useConfigurator((state) => state.settings);
  const print = settings.printTypes.find((type) => type.id === config.print);

  // The configuration as a message, with the link that reopens it.
  const message = () =>
    tc("whatsapp", {
      model: localized(model.name, locale),
      size: dimsText(config.size),
      board: tb(`colors.${config.board}`),
      qty: config.qty,
      print: print ? localized(print.label, locale) : tc("summary.noPrint"),
      url: window.location.href,
    });

  return (
    <Step n={7} title={t("title")}>
      {/* Sent to the shop in P2.7 (docs/PLAN.md): until then, WhatsApp carries the configuration. */}
      <form className="relative space-y-4" onSubmit={(event) => event.preventDefault()}>
        <ContactFields idPrefix={`${id}-contact`} errors={[]} company />
        <div className="space-y-1.5">
          <label htmlFor={`${id}-city`} className="block text-sm font-semibold">
            {t("city")}
          </label>
          <Input
            id={`${id}-city`}
            name="city"
            autoComplete="address-level2"
            maxLength={100}
            className="h-11 border-line-strong bg-white px-3 text-base"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-message`} className="block text-sm font-semibold">
            {t("message")}
          </label>
          <textarea
            id={`${id}-message`}
            name="message"
            rows={4}
            maxLength={5000}
            placeholder={t("messagePlaceholder")}
            className="w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>

        <Summary />

        <Button type="submit" disabled className="h-12 w-full text-base font-semibold">
          {t("send")}
        </Button>
        <p className="text-[13px] text-ink-soft">{t("sendSoon")}</p>
        <a
          href={whatsappHref(whatsapp)}
          onClick={(event) => {
            event.currentTarget.href = whatsappHref(whatsapp, message());
          }}
          className="block text-center text-[15px] font-semibold text-brand-purple underline"
        >
          {t("whatsapp")}
        </a>
      </form>

      <dl className="mt-5 space-y-1.5 border-t pt-4 text-[13px] text-ink-soft">
        {(["delais", "livraison", "paiement"] as const).map((key) => {
          const text = settings.infoTexts[key];
          return text ? (
            <div key={key} className="flex flex-wrap gap-x-1.5">
              <dt className="font-semibold text-ink">{t(`info.${key}`)} :</dt>
              <dd>{localized(text, locale)}</dd>
            </div>
          ) : null;
        })}
        <p className="pt-1">{t("check")}</p>
      </dl>
    </Step>
  );
}
