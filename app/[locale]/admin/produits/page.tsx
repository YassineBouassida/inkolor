import { asc } from "drizzle-orm";
import { ProductToggle } from "@/components/admin/product-editors";
import { Card, PageHeader } from "@/components/admin/ui";
import { db } from "@/db";
import { products, type Localized } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireBackOffice } from "@/lib/admin/guard";
import { bt } from "@/lib/admin/i18n";
import { getSetting } from "@/lib/admin/settings";
import { localized } from "@/lib/localized";

// Produits (docs/BACK-OFFICE.md), admin only: every product, shown or hidden on the site, with
// a link to edit its texts. Prices come with Phase 3 (/admin/prix).

export default async function ProductsPage() {
  await requireBackOffice("/admin/produits", { adminOnly: true });
  const [rows, categories] = await Promise.all([
    db
      .select({
        id: products.id,
        slug: products.slug,
        category: products.category,
        enabled: products.enabled,
        version: products.version,
        schema: products.schema,
        schemaEditedAt: products.schemaEditedAt,
      })
      .from(products)
      .orderBy(asc(products.sortOrder)),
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
      <PageHeader title={bt("products.title")} />
      <p className="mb-4 max-w-3xl text-sm text-ink-muted">{bt("products.hint")}</p>
      <div className="max-w-3xl space-y-4">
        {groups.map((group) => (
          <Card key={group.slug} title={group.name}>
            <ul className="divide-y">
              {group.products.map((product) => {
                const name = localized(product.schema.name, "fr");
                return (
                  <li key={product.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/produits/${product.id}`}
                        className="font-medium text-brand-purple hover:underline"
                      >
                        {name}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        v{product.version}
                        {product.schemaEditedAt && ` · ${bt("products.edited")}`}
                        {!product.enabled && ` · ${bt("products.disabled")}`}
                      </p>
                    </div>
                    <ProductToggle id={product.id} name={name} enabled={product.enabled} />
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
