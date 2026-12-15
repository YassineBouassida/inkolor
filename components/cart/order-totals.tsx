import { useTranslations } from "next-intl";
import { formatDinars } from "@/lib/money";

// Totals of a cart or an order: HT, VAT and TTC (CLAUDE.md: TTC shown, HT in the summary), and
// the deposit when the shop asks for one. Delivery is never in them: its fee is confirmed later.

export function OrderTotals({
  totals,
  vatBasisPoints,
  deposit,
  depositBasisPoints,
}: {
  totals: { ht: number; vat: number; ttc: number };
  vatBasisPoints: number;
  deposit?: number | null;
  depositBasisPoints?: number | null;
}) {
  const t = useTranslations("Cart");
  const money = (millimes: number) => <bdi dir="ltr">{formatDinars(millimes)}</bdi>;
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-[15px]">
      <dt className="text-ink-muted">{t("totalHt")}</dt>
      <dd className="text-end">{money(totals.ht)}</dd>
      <dt className="text-ink-muted">{t("vat", { rate: vatBasisPoints / 100 })}</dt>
      <dd className="text-end">{money(totals.vat)}</dd>
      <dt className="font-semibold">{t("totalTtc")}</dt>
      <dd className="text-end text-lg font-bold text-brand-purple" data-testid="order-total">
        {money(totals.ttc)}
      </dd>
      {deposit != null && depositBasisPoints != null && (
        <>
          <dt className="text-ink-muted">{t("deposit", { rate: depositBasisPoints / 100 })}</dt>
          <dd className="text-end font-semibold">{money(deposit)}</dd>
        </>
      )}
      <dd className="col-span-2 mt-1 text-xs text-ink-muted">{t("deliveryNote")}</dd>
    </dl>
  );
}
