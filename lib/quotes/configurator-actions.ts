"use server";

import { createTranslator } from "next-intl";
import * as z from "zod";
import { db } from "@/db";
import { uploads, type uploadPurposes } from "@/db/schema";
import type { Locale } from "@/i18n/routing";
import {
  decodeConfig,
  encodeConfig,
  findSize,
  isCustomSize,
  thickness,
  type BoxCatalogModel,
  type BoxConfig,
} from "@/lib/box-config/config";
import { boxPrice, type BoxPrice } from "@/lib/box-config/price";
import { dieline } from "@/lib/box/dieline";
import { boxModels } from "@/lib/box/models";
import { toPDF } from "@/lib/box/pdf";
import { toSVG } from "@/lib/box/svg";
import { getBoxCatalog, getConfiguratorSettings, getDisplayCatalog } from "@/lib/configurator";
import {
  adviceFor,
  decodeDisplay,
  displayFaces,
  encodeDisplay,
  type DisplayCatalog,
  type DisplayConfig,
} from "@/lib/display/config";
import { displaySVG } from "@/lib/display/drawing";
import { localized } from "@/lib/localized";
import { formatDinars } from "@/lib/money";
import { storageKeyFor, writeBytes } from "@/lib/storage";
import {
  checkContact,
  messages,
  store,
  type ContactInput,
  type QuoteResult,
  type SummaryRow,
} from "./submit";

// Quote requests from the 3D configurators (docs/SUR-MESURE.md §5, docs/PLAN.md P2.7). The
// configuration arrives as its `?c=` text and is decoded against the catalogue as it is now:
// if that doesn't give back the same text, the catalogue changed under the visitor and the
// request is refused ("configuration"). Price, summary and the dieline or plan are made here,
// never taken from the browser. The visitor's pictures and 3D snapshot are uploads already.

const placement = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  scale: z.number().min(1).max(1000),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
});
const artworkInput = z
  .array(z.object({ face: z.string().max(30), uploadId: z.uuid(), placement }))
  .max(10);
const configuratorInput = z.object({
  c: z.string().max(2000),
  artwork: artworkInput,
  snapshot: z.uuid().nullable(),
  city: z.string().max(500).default(""),
  address: z.string().max(1000).default(""),
  message: z.string().max(5000).default(""),
});

type ConfiguratorInput = z.input<typeof configuratorInput> & { contact: ContactInput };

const text = (value: string, max: number) => value.trim().slice(0, max) || null;
// Numbers kept in their order inside an Arabic sentence (FSI … PDI).
const isolate = (value: string) => `⁨${value}⁩`;

/** A file the server makes for a request (dieline, plan), stored and attached like the rest. */
async function saveFile(
  quoteId: number,
  name: string,
  mimeType: string,
  bytes: Uint8Array,
  purpose: (typeof uploadPurposes)[number],
) {
  const id = crypto.randomUUID();
  const storageKey = storageKeyFor(id, name);
  await writeBytes(storageKey, bytes);
  await db.insert(uploads).values({
    id,
    storageKey,
    originalName: name,
    mimeType,
    sizeBytes: bytes.length,
    purpose,
    status: "uploaded",
    quoteRequestId: quoteId,
  });
  return name;
}

/** The visitor's pictures on the faces this configuration prints, and their placements. */
function pictures(artwork: z.infer<typeof artworkInput>, faces: readonly string[]) {
  const kept = artwork.filter((item) => faces.includes(item.face));
  return {
    uploadIds: kept.map((item) => item.uploadId),
    placements: Object.fromEntries(kept.map((item) => [item.face, item.placement])),
  };
}

function boxLines(
  locale: Locale,
  model: BoxCatalogModel,
  config: BoxConfig,
  printLabel: string | null,
  price: BoxPrice,
): SummaryRow[] {
  const t = createTranslator({ locale, messages: messages[locale], namespace: "BoxConfigurator" });
  const faces = createTranslator({
    locale,
    messages: messages[locale],
    namespace: "BoxArtwork.faces",
  });
  const grade = `steps.board.grades.${config.grade}` as "steps.board.grades.simple-cannelure";
  const { L, W, H } = config.size;
  const rows: SummaryRow[] = [
    { label: t("request.model"), value: `${localized(model.name, locale)} (${model.standard})` },
    {
      label: t("request.size"),
      value:
        isolate(`${L} × ${W} × ${H} mm`) +
        (isCustomSize(model, config.size) ? ` · ${t("request.customSize")}` : ""),
    },
    { label: t("request.quantity"), value: t("chips.pieces", { count: config.qty }) },
    {
      label: t("request.board"),
      value: [
        t(`steps.board.colors.${config.board}`),
        ...(model.boardGrades.length > 1 ? [t.has(grade) ? t(grade) : config.grade] : []),
      ].join(" · "),
    },
    {
      label: t("request.zones"),
      value: config.zones.map((face) => faces(face)).join(", ") || t("request.noPrint"),
    },
  ];
  if (config.zones.length > 0) {
    rows.push({ label: t("request.print"), value: printLabel ?? t("request.printPending") });
  }
  if (config.design) rows.push({ label: t("request.design"), value: t("request.designAsked") });
  rows.push({
    label: t("request.price"),
    value:
      price.kind === "price"
        ? t("request.priceValue", {
            ttc: isolate(formatDinars(price.totalTtc)),
            ht: isolate(formatDinars(price.totalHt)),
          })
        : t("request.onQuote"),
  });
  return rows;
}

export async function submitBoxQuote(input: ConfiguratorInput): Promise<QuoteResult> {
  const checked = await checkContact(input.contact);
  if (!checked.ok) return checked.result;
  const parsed = configuratorInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "configuration" };
  const { c, artwork, snapshot, city, message } = parsed.data;

  const [catalog, settings] = await Promise.all([getBoxCatalog(), getConfiguratorSettings()]);
  const models = catalog.filter((model) => boxModels[model.id] && model.sizes.length > 0);
  if (models.length === 0) return { ok: false, error: "configuration" };
  const config = decodeConfig(c, models, settings.printTypes);
  if (encodeConfig(config) !== c) return { ok: false, error: "configuration" };
  const model = models.find((candidate) => candidate.id === config.model)!;
  const price = boxPrice(model, config, settings);
  const print = settings.printTypes.find((type) => type.id === config.print);
  const { uploadIds, placements } = pictures(artwork, config.zones);
  const lines = (locale: Locale) =>
    boxLines(locale, model, config, print ? localized(print.label, locale) : null, price);
  const subject = (locale: Locale) => localized(model.name, locale);

  return store(checked, {
    source: "box",
    modelId: model.id,
    modelVersion: model.version,
    config: {
      configurator: "box",
      c,
      config,
      standardSize: !!findSize(model, config.size),
      placements,
      subject: subject("fr"),
      lines: lines("fr"),
    },
    quantity: config.qty,
    indicativeTotalMillimes: price.kind === "price" ? price.totalTtc : null,
    city: text(city, 100),
    message: text(message, 5000),
    uploadIds: [...uploadIds, ...(snapshot ? [snapshot] : [])],
    subject: { fr: subject("fr"), ar: subject("ar") },
    lines: { fr: lines("fr"), ar: lines("ar") },
    // The dieline from the configuration as checked here, as the back office will open it.
    attach: async ({ id, reference }) => {
      const dims = { ...config.size, t: thickness(model, config.grade) };
      const drawn = dieline(boxModels[model.id], dims);
      const options = {
        title: `${localized(model.name, "fr")} (${model.standard})`,
        dims: config.size,
        date: new Date(),
      };
      const name = `Plan-de-decoupe-${reference}`;
      return [
        await saveFile(
          id,
          `${name}.svg`,
          "image/svg+xml",
          new TextEncoder().encode(toSVG(drawn, options)),
          "dieline",
        ),
        await saveFile(
          id,
          `${name}.pdf`,
          "application/pdf",
          await toPDF(drawn, options),
          "dieline",
        ),
      ];
    },
  });
}

function displayLines(locale: Locale, catalog: DisplayCatalog, config: DisplayConfig) {
  const t = createTranslator({
    locale,
    messages: messages[locale],
    namespace: "DisplayConfigurator",
  });
  const { shelves } = config;
  const rows: SummaryRow[] = [
    {
      label: t("request.size"),
      value: isolate(`${config.height} × ${config.width} × ${config.depth} cm`),
    },
    {
      label: t("request.header"),
      value: t("request.headerValue", {
        shape: t(`steps.size.headerShapes.${config.header.shape}`),
        height: config.header.height,
      }),
    },
    { label: t("request.sideTop"), value: t(`steps.size.sideTops.${config.sideTop}`) },
    { label: t("request.band"), value: isolate(`${config.band} cm`) },
    {
      label: t("request.shelves"),
      value: t("request.shelvesValue", {
        count: t("chips.shelves", { count: shelves.count }),
        spacing:
          shelves.spacing === null
            ? t("request.spacingAuto")
            : t("request.spacingFixed", { spacing: shelves.spacing }),
        lip: shelves.lip,
        tilt: t(shelves.tilted ? "steps.shelves.tilted" : "steps.shelves.flat"),
      }),
    },
    { label: t("request.base"), value: t(`steps.base.options.${config.base}.label`) },
  ];
  if (config.load !== null) {
    const advice =
      `steps.load.advice.${adviceFor(catalog, config.load)}` as "steps.load.advice.sur-devis";
    rows.push({
      label: t("request.load"),
      value: t("request.loadValue", {
        kg: config.load,
        advice: t.has(advice) ? t(advice) : "",
      }),
    });
  }
  rows.push(
    { label: t("request.color"), value: t(`steps.color.options.${config.color}`) },
    { label: t("request.quantity"), value: t("chips.pieces", { count: config.qty }) },
  );
  return rows;
}

export async function submitDisplayQuote(input: ConfiguratorInput): Promise<QuoteResult> {
  const checked = await checkContact(input.contact);
  if (!checked.ok) return checked.result;
  const parsed = configuratorInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "configuration" };
  const { c, artwork, snapshot, city, address, message } = parsed.data;

  const catalog = await getDisplayCatalog();
  if (!catalog) return { ok: false, error: "configuration" };
  const config = decodeDisplay(c, catalog);
  if (encodeDisplay(config) !== c) return { ok: false, error: "configuration" };
  const { uploadIds, placements } = pictures(artwork, displayFaces);
  const lines = (locale: Locale) => displayLines(locale, catalog, config);
  const subject = (locale: Locale) => localized(catalog.name, locale);

  return store(checked, {
    source: "display",
    modelId: catalog.id,
    modelVersion: catalog.version,
    config: {
      configurator: "display",
      c,
      config,
      placements,
      subject: subject("fr"),
      lines: lines("fr"),
    },
    quantity: config.qty,
    // No price grid for displays in v1: always on quote.
    indicativeTotalMillimes: null,
    city: text(city, 100),
    address: text(address, 300),
    message: text(message, 5000),
    uploadIds: [...uploadIds, ...(snapshot ? [snapshot] : [])],
    subject: { fr: subject("fr"), ar: subject("ar") },
    lines: { fr: lines("fr"), ar: lines("ar") },
    attach: async ({ id, reference }) => {
      const svg = displaySVG(config, { title: localized(catalog.name, "fr"), date: new Date() });
      return [
        await saveFile(
          id,
          `Plan-presentoir-${reference}.svg`,
          "image/svg+xml",
          new TextEncoder().encode(svg),
          "dieline",
        ),
      ];
    },
  });
}
