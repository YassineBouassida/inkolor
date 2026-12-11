import type { Catalog, Localized, Product } from "./definition.ts";
import {
  customSize,
  formFields,
  resolveOptions,
  visibleFieldKeys,
  type FormValues,
  type SizeValue,
} from "./engine.ts";

// A configuration in plain words ("Papier : Couché mat 350 g"), for the WhatsApp message now and
// for the quote emails and back office later (docs/SUR-MESURE.md §5).

export type SummaryWords = {
  yes: string;
  no: string;
  files: (count: number) => string;
  units: { mm: string; cm: string; pieces: string };
};

export type SummaryLine = { key: string; label: string; value: string };

function text(value: Localized, locale: string) {
  return (locale === "ar" && value.ar) || value.fr;
}

export function configurationSummary(
  product: Product,
  catalog: Catalog,
  values: FormValues,
  locale: string,
  words: SummaryWords,
): SummaryLine[] {
  const fields = formFields(product, catalog);
  const shown = visibleFieldKeys(fields, values);
  const lines: SummaryLine[] = [];

  for (const field of fields) {
    const value = values[field.key];
    if (!shown.has(field.key) || value === undefined || value === "") continue;
    const optionLabel = (choice: unknown) => {
      const option = resolveOptions(field, catalog).find((o) => o.value === choice);
      return option ? text(option.label, locale) : String(choice);
    };
    let shownValue: string;
    switch (field.type) {
      case "select":
      case "cards":
        shownValue = optionLabel(value);
        break;
      case "checkboxes": {
        const chosen = value as string[];
        if (chosen.length === 0) continue;
        shownValue = chosen.map(optionLabel).join(", ");
        break;
      }
      case "toggle":
        shownValue = value ? words.yes : words.no;
        break;
      case "size": {
        const size = value as SizeValue;
        const preset = field.presets.find((p) => p.value === size.preset);
        const factor = field.unit === "cm" ? 10 : 1;
        shownValue =
          preset && size.preset !== customSize
            ? text(preset.label, locale)
            : `${size.wMm / factor} × ${size.hMm / factor} ${words.units[field.unit]}`;
        break;
      }
      case "dimensions": {
        const dims = value as Record<string, number>;
        shownValue = `${field.axes.map((axis) => dims[axis]).join(" × ")} ${words.units[field.unit]}`;
        break;
      }
      case "quantity":
        shownValue = `${value} ${words.units.pieces}`;
        break;
      case "file": {
        const count = (value as string[]).length;
        if (count === 0) continue;
        shownValue = words.files(count);
        break;
      }
      default:
        shownValue = String(value).trim();
    }
    lines.push({ key: field.key, label: text(field.label, locale), value: shownValue });
  }
  return lines;
}
