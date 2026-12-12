import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { BoxDev } from "@/components/box/box-dev";
import type { Locale } from "@/i18n/routing";
import { getBoxCatalog } from "@/lib/configurator";
import { devPagesEnabled } from "@/lib/dev-pages";
import { localized } from "@/lib/localized";

// Dev only (404 in production, see devPagesEnabled): the 3D folding box of docs/PLAN.md P2.3,
// before the configurator page (P2.5).

export const metadata = { title: "Boîtes 3D (dev)", robots: { index: false, follow: false } };

export default async function BoxDevPage({ params }: PageProps<"/[locale]/dev/boites">) {
  if (!devPagesEnabled()) notFound();
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const catalog = await getBoxCatalog();

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">
      <h1 className="mb-6 text-3xl font-bold">Boîtes 3D</h1>
      <BoxDev
        models={catalog
          .filter((model) => model.sizes.length > 0)
          .map((model) => ({
            id: model.id,
            name: localized(model.name, locale),
            standard: model.standard,
            thickness: Object.values(model.thicknessMm)[0] ?? 3,
            sizes: model.sizes.map(({ L, W, H }) => ({ L, W, H })),
          }))}
      />
    </div>
  );
}
