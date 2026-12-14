import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

// A configurator switched off in the back office (Configurateur): said plainly, with the way to
// the custom-project form, rather than a not-found page served with a 200 (it streams).

export async function ConfiguratorUnavailable() {
  const t = await getTranslations("Configurator");
  return (
    <div role="status" className="rounded-2xl border bg-white p-6">
      <p className="text-ink-soft">{t("unavailable")}</p>
      <Button asChild className="mt-4 h-11 px-5 font-semibold">
        <Link href="/sur-mesure#projet">{t("unavailableLink")}</Link>
      </Button>
    </div>
  );
}
