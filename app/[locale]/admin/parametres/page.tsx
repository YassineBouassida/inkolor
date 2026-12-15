import {
  OrderSettingsForm,
  ShopContactForm,
  QuoteTextsForm,
  RecipientsForm,
  VatForm,
} from "@/components/admin/settings-forms";
import { Card, PageHeader } from "@/components/admin/ui";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import {
  getSetting,
  orderSettings,
  toConfirm,
  vatBasisPoints,
  type QuoteTexts,
} from "@/lib/admin/settings";
import { percentInput } from "@/lib/money";
import { formatPhone, type ShopContact } from "@/lib/shop";

// Paramètres (docs/BACK-OFFICE.md), admin only: shop details, VAT, notification recipients, the
// quote PDF texts and the checkout's payment settings (P3.3).

export default async function SettingsPage() {
  await requireBackOffice("/admin/parametres", { adminOnly: true });
  const [contact, vat, recipients, quote, payment] = await Promise.all([
    getSetting<ShopContact>("shop.contact"),
    vatBasisPoints(),
    getSetting<string[]>("notifications.recipients"),
    getSetting<Partial<QuoteTexts>>("quote.texts"),
    orderSettings(),
  ]);
  // Placeholders aren't shown as values: an empty field puts them back on the PDF.
  const quoteText = (value: unknown) =>
    typeof value === "string" && value !== toConfirm ? value : "";

  return (
    <>
      <PageHeader title={bt("settings.title")} />
      <div className="max-w-3xl space-y-4">
        <Card title={bt("settings.contact.title")}>
          <p className="mb-4 text-sm text-ink-muted">{bt("settings.contact.hint")}</p>
          <ShopContactForm
            values={{
              phones: (contact?.phones ?? []).map(formatPhone).join("\n"),
              whatsapp: contact ? formatPhone(contact.whatsapp) : "",
              street: contact?.street ?? "",
              cityFr: contact?.city.fr ?? "",
              cityAr: contact?.city.ar ?? "",
              postalCode: contact?.postalCode ?? "",
              hoursFr: contact?.hours?.fr ?? "",
              hoursAr: contact?.hours?.ar ?? "",
              email: contact?.email ?? "",
              facebook: contact?.social.facebook ?? "",
              instagram: contact?.social.instagram ?? "",
              tiktok: contact?.social.tiktok ?? "",
              linkedin: contact?.social.linkedin ?? "",
            }}
          />
        </Card>
        <Card title={bt("settings.vat.title")}>
          <VatForm percent={(vat / 100).toLocaleString("fr-FR")} />
        </Card>
        <Card title={bt("settings.notifications.title")}>
          <RecipientsForm emails={(recipients ?? []).join("\n")} />
        </Card>
        <Card title={bt("settings.quote.title")}>
          <QuoteTextsForm
            values={{
              validityDays: String(quote?.validityDays ?? 30),
              delays: quoteText(quote?.delays),
              payment: quoteText(quote?.payment),
              conditions: quoteText(quote?.conditions),
              footer: quoteText(quote?.footer),
            }}
          />
        </Card>
        <Card title={bt("settings.orders.title")}>
          <p className="mb-4 text-sm text-ink-muted">{bt("settings.orders.hint")}</p>
          <OrderSettingsForm
            values={{
              deposit: payment.depositBasisPoints ? percentInput(payment.depositBasisPoints) : "",
              transfer: payment.transfer ?? "",
              d17: payment.d17 ?? "",
            }}
          />
        </Card>
      </div>
    </>
  );
}
