import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { PlaygroundLoader } from "@/components/three/playground-loader";
import type { Locale } from "@/i18n/routing";
import { devPagesEnabled } from "@/lib/dev-pages";

// Dev only (404 in production, see devPagesEnabled): the 3D warm-up of docs/PLAN.md P2.1.
// Notes in docs/NOTES-3D.md.

export const metadata = { title: "3D (dev)", robots: { index: false, follow: false } };

export default async function ThreeDevPage({ params }: PageProps<"/[locale]/dev/3d">) {
  if (!devPagesEnabled()) notFound();
  setRequestLocale((await params).locale as Locale);

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">
      <h1 className="mb-2 text-3xl font-bold">3D : panneau et charnière</h1>
      <p className="mb-6 text-ink-soft">
        Un fond en carton, un rabat sur charnière, une face imprimée. Bac à sable avant les
        configurateurs.
      </p>
      <PlaygroundLoader />
    </div>
  );
}
