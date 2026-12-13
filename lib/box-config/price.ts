import {
  findSize,
  type BoxCatalogModel,
  type BoxConfig,
  type ConfiguratorSettings,
} from "./config";

// The box's indicative price (docs/SUR-MESURE.md §3, Price), in millimes. Board per piece from
// the size's price, plus sérigraphie per colour and printed face (a higher price below the
// small-run threshold), plus the plates unless the quantity makes them free. Anything without
// a price is "Sur devis": nothing is ever guessed. Recomputed on the server with the quote (P2.7).

export type QuoteReason =
  "hidden" | "customSize" | "boardPrice" | "printType" | "printPrice" | "platePrice";

export type BoxPrice =
  | { kind: "quote"; reasons: QuoteReason[] }
  | {
      kind: "price";
      /** Per piece, HT. */
      board: number;
      print: number;
      unitHt: number;
      unitTtc: number;
      /** Once per order, HT (0 when free). */
      plates: number;
      totalHt: number;
      vat: number;
      totalTtc: number;
      /** Zones are ticked but no print type chosen yet: the price is the plain box's. */
      printPending: boolean;
    };

export function withVat(millimes: number, vatBasisPoints: number) {
  return millimes + Math.round((millimes * vatBasisPoints) / 10000);
}

/** The board's price per piece for a colour at this size, HT, or null ("Sur devis"). */
export function boardPrice(model: BoxCatalogModel, config: Pick<BoxConfig, "size">, color: string) {
  const size = findSize(model, config.size);
  if (!size) return null;
  return color === "blanc" ? size.priceWhite : size.priceBrown;
}

/** Sérigraphie per piece for a print type, HT, or null. */
export function printPrice(
  settings: ConfiguratorSettings,
  config: Pick<BoxConfig, "qty" | "zones">,
  printId: string,
) {
  const type = settings.printTypes.find((candidate) => candidate.id === printId);
  if (!type?.priced) return null;
  const prices = settings.printPrices;
  const perColourFace =
    config.qty < settings.smallRunThreshold
      ? prices.smallRunPerColourFaceMillimes
      : prices.perColourFaceMillimes;
  if (perColourFace === null) return null;
  return (type.colours ?? 1) * Math.max(1, config.zones.length) * perColourFace;
}

export function boxPrice(
  model: BoxCatalogModel,
  config: BoxConfig,
  settings: ConfiguratorSettings,
): BoxPrice {
  const reasons: QuoteReason[] = [];
  if (!settings.showPrices) return { kind: "quote", reasons: ["hidden"] };
  if (!findSize(model, config.size)) reasons.push("customSize");
  const board = boardPrice(model, config, config.board);
  if (board === null && !reasons.includes("customSize")) reasons.push("boardPrice");

  const printing = config.zones.length > 0 && config.print !== null;
  let print = 0;
  let plates = 0;
  if (printing) {
    const type = settings.printTypes.find((candidate) => candidate.id === config.print);
    if (!type?.priced) reasons.push("printType");
    else {
      const perPiece = printPrice(settings, config, type.id);
      if (perPiece === null) reasons.push("printPrice");
      else print = perPiece;
      if (config.qty < settings.plateFreeFromQty) {
        const plate = settings.printPrices.platePerColourFaceMillimes;
        if (plate === null) reasons.push("platePrice");
        else plates = (type.colours ?? 1) * config.zones.length * plate;
      }
    }
  }
  if (reasons.length > 0 || board === null) return { kind: "quote", reasons };

  const unitHt = board + print;
  const totalHt = unitHt * config.qty + plates;
  const totalTtc = withVat(totalHt, settings.vatBasisPoints);
  return {
    kind: "price",
    board,
    print,
    unitHt,
    unitTtc: withVat(unitHt, settings.vatBasisPoints),
    plates,
    totalHt,
    vat: totalTtc - totalHt,
    totalTtc,
    printPending: config.zones.length > 0 && config.print === null,
  };
}
