import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { containerClass, h2Class } from "./section";

/** Client names (text, no logos) from approved work; hidden below four (docs/LANDING.md §9). */
export async function TrustedBy({ clients }: { clients: string[] }) {
  if (clients.length < 4) return null;
  const t = await getTranslations("Home.trusted");

  return (
    <section className={cn(containerClass, "pb-16 lg:pb-20")}>
      <h2 className={cn(h2Class, "mb-6 text-center")}>{t("title")}</h2>
      <ul className="flex flex-wrap justify-center gap-3">
        {clients.map((client) => (
          <li
            key={client}
            className="rounded-full border bg-white px-5 py-2.5 font-heading text-lg font-semibold text-ink-soft"
          >
            {client}
          </li>
        ))}
      </ul>
    </section>
  );
}
