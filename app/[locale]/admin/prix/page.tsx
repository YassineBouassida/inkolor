import { Card, PageHeader } from "@/components/admin/ui";
import type { Localized } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { productsWithPrices } from "@/lib/admin/prices";
import { getSetting } from "@/lib/admin/settings";
import { localized } from "@/lib/localized";

// Prix (docs/BACK-OFFICE.md), admin only: the products with a price table, and how far each is
// filled. Products on quote only (packaging, signage…) have no table and aren't listed.

export default async function PricesPage() {
  await requireBackOffice("/admin/prix", { adminOnly: true });
  const [rows, categories] = await Promise.all([
    productsWithPrices(),
    getSetting<{ slug: string; name: Localized }[]>("catalog.categories"),
  ]);
  const groups = (categories ?? [])
    .map((category) => ({
      slug: category.slug,
      name: localized(category.name, "fr"),
      products: rows.filter((row) => row.category === category.slug),
    }))
    .filter((group) => group.products.length > 0);

  return (
    <>
      <PageHeader title={bt("prices.title")} />
      <p className="mb-4 max-w-3xl text-sm text-ink-muted">{bt("prices.hint")}</p>
      <div className="max-w-3xl space-y-4">
        {groups.map((group) => (
          <Card key={group.slug} title={group.name}>
            <ul className="divide-y">
              {group.products.map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <Link
                      href={`/admin/prix/${product.id}`}
                      className="font-medium text-brand-purple hover:underline"
                    >
                      {localized(product.name, "fr")}
                    </Link>
                    <p className="text-xs text-ink-muted">
                      {bt(`prices.mode.${product.mode}`)}
                      {product.addons > 0 &&
                        ` · ${bt("prices.addonsCount", { count: product.addons })}`}
                      {!product.enabled && ` · ${bt("prices.hidden")}`}
                    </p>
                  </div>
                  <span
                    className={
                      product.prices > 0
                        ? "shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
                        : "shrink-0 rounded-full bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink-muted"
                    }
                  >
                    {product.prices > 0
                      ? bt("prices.count", { count: product.prices })
                      : bt("prices.onQuote")}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
