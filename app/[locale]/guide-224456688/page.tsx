import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { PageHeader } from "@/components/admin/ui";
import { bt } from "@/lib/admin/i18n";
import { siteUrl } from "@/lib/site-url";
import messages from "@/messages/back-office.fr.json";

// Guide du back office, for the shop team: three short videos, then each screen step by step.
// Open to whoever has its link, and only them: the number in the address is the key, so nothing
// on the site links here, it is never indexed (noindex, not in the sitemap, and not in robots.txt
// either, which would publish the address), and leaving it sends no referrer. French only.
// The text is in messages/back-office.fr.json ("guide"); the screenshots and videos are made by
// e2e/guide.spec.ts into content/guide and served by app/api/guide-224456688.

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { absolute: "Guide du back office · INK'OLORS" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

type Guide = {
  lead: string;
  facts: Record<string, string>;
  videos: {
    eyebrow: string;
    title: string;
    intro: string;
    items: Record<
      "quotes" | "orders" | "follow",
      { title: string; text: string; duration: string }
    >;
  };
  chapters: Record<
    "login" | "quotes" | "prices" | "orders" | "production",
    Record<string, string> & { steps: Record<string, string> }
  >;
  emails: {
    eyebrow: string;
    title: string;
    intro: string;
    columns: { when: string; who: string; what: string };
    rows: Record<string, [string, string, string]>;
    note: string;
  };
  launch: {
    eyebrow: string;
    title: string;
    intro: string;
    items: Record<string, [string, string]>;
    settingsCaption: string;
    portfolioCaption: string;
  };
  alt: Record<string, string>;
  footer: string;
};

const media = (file: string) => `/api/guide-224456688/${file}`;

/** The guide's inline marks: [[label on screen]] and **bold**. */
function Marked({ text }: { text: string }) {
  return text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("[[") ? (
      <span
        key={index}
        className="rounded-md bg-purple-tint px-1.5 py-px text-[0.92em] font-semibold text-ink"
      >
        {part.slice(2, -2)}
      </span>
    ) : part.startsWith("**") ? (
      <strong key={index} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

function Shot({ file, alt, caption }: { file: string; alt: string; caption?: string }) {
  return (
    <figure>
      <Image
        src={media(file)}
        alt={alt}
        width={1280}
        height={720}
        // Served by the guarded route as is: the image optimiser has no session to fetch it with.
        unoptimized
        className="h-auto w-full rounded-xl border"
      />
      {caption && (
        <figcaption className="mt-2 text-[13px] text-ink-muted">
          <Marked text={caption} />
        </figcaption>
      )}
    </figure>
  );
}

function Steps({ steps }: { steps: Record<string, string> }) {
  return (
    <ol className="grid gap-3">
      {Object.entries(steps).map(([number, text]) => (
        <li key={number} className="grid grid-cols-[30px_minmax(0,1fr)] gap-2.5">
          <span
            aria-hidden
            className="flex size-[30px] items-center justify-center rounded-full bg-brand-purple font-heading text-sm font-bold text-white"
          >
            {number}
          </span>
          <p className="pt-0.5">
            <Marked text={text} />
          </p>
        </li>
      ))}
    </ol>
  );
}

function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20">
      <p className="mb-1 text-xs font-semibold tracking-widest text-brand-purple uppercase">
        {eyebrow}
      </p>
      <h2 id={`${id}-title`} className="text-2xl font-bold">
        {title}
      </h2>
      {intro && (
        <p className="mt-2 max-w-3xl text-ink-soft">
          <Marked text={intro} />
        </p>
      )}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

const pair =
  "grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]";
const note = "rounded-e-xl border-s-4 border-cmyk-yellow bg-white px-4 py-3 text-[15px]";

export default async function GuidePage({ params }: PageProps<"/[locale]/guide-224456688">) {
  const { locale } = await params;
  if (locale !== "fr") notFound();
  const guide = messages.guide as unknown as Guide;
  const { login, quotes, prices, orders, production } = guide.chapters;
  const sections = [
    ["videos", guide.videos.title],
    ["connexion", login.title],
    ["devis", quotes.title],
    ["prix", prices.title],
    ["commandes", orders.title],
    ["production", production.title],
    ["emails", guide.emails.title],
    ["lancement", guide.launch.title],
  ] as const;
  const videos = [
    ["quotes", "guide-1-devis.webm", "02-tableau-de-bord.png"],
    ["orders", "guide-2-prix-commandes.webm", "09-tableau-commandes.png"],
    ["follow", "guide-3-suivi.webm", "14-fiche.png"],
  ] as const;

  return (
    <main className="flex-1 bg-paper px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-5xl">
        <p className="mb-2 font-heading text-lg font-bold text-brand-purple">INK&apos;OLORS</p>
        <PageHeader title={bt("guide.title")} />
        <p className="max-w-3xl text-[17px] text-ink-soft">{guide.lead}</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {Object.values(guide.facts).map((fact) => (
            <li
              key={fact}
              className="rounded-full bg-purple-tint px-3 py-1 text-[13px] font-semibold text-brand-purple"
            >
              {fact}
            </li>
          ))}
        </ul>
        <nav aria-label={bt("guide.toc")} className="mt-6 flex flex-wrap gap-2">
          {sections.map(([id, title]) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-lg border bg-white px-3 py-1.5 text-sm font-medium hover:border-brand-purple hover:text-brand-purple"
            >
              {title}
            </a>
          ))}
        </nav>

        <div className="mt-10 space-y-14">
          <Section
            id="videos"
            eyebrow={guide.videos.eyebrow}
            title={guide.videos.title}
            intro={guide.videos.intro}
          >
            {videos.map(([key, file, poster]) => {
              const video = guide.videos.items[key];
              return (
                <article
                  key={key}
                  className="grid grid-cols-[minmax(0,1fr)] items-center gap-5 rounded-2xl border bg-white p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
                >
                  <video
                    controls
                    preload="metadata"
                    poster={media(poster)}
                    src={media(file)}
                    aria-label={bt("guide.videoLabel", { title: video.title })}
                    className="aspect-video w-full rounded-lg bg-black"
                  />
                  <div>
                    <h3 className="text-lg font-semibold">{video.title}</h3>
                    <p className="mt-1.5 text-[15px] text-ink-soft">{video.text}</p>
                    <p className="mt-2 text-[13px] font-semibold text-brand-purple tabular-nums">
                      {video.duration}
                    </p>
                  </div>
                </article>
              );
            })}
          </Section>

          <Section id="connexion" eyebrow={login.eyebrow} title={login.title}>
            <div className={pair}>
              <Steps steps={login.steps} />
              <Shot file="01-connexion.png" alt={guide.alt.login} caption={login.caption} />
            </div>
            <p className={note}>
              <Marked text={login.note} />
            </p>
            <div className={pair}>
              <Shot file="02-tableau-de-bord.png" alt={guide.alt.dashboard} />
              <div>
                <h3 className="text-lg font-semibold">{login.dashboardTitle}</h3>
                <p className="mt-2 text-ink-soft">{login.dashboardText}</p>
              </div>
            </div>
          </Section>

          <Section id="devis" eyebrow={quotes.eyebrow} title={quotes.title} intro={quotes.intro}>
            <div className={pair}>
              <Steps steps={quotes.steps} />
              <Shot file="05-lignes-devis.png" alt={guide.alt.lines} caption={quotes.caption} />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
              <Shot file="04-demande.png" alt={guide.alt.request} caption={quotes.requestCaption} />
              <Shot file="06-envoi-devis.png" alt={guide.alt.sent} caption={quotes.sentCaption} />
            </div>
            <p className={note}>
              <Marked text={quotes.note} />
            </p>
          </Section>

          <Section id="prix" eyebrow={prices.eyebrow} title={prices.title} intro={prices.intro}>
            <div className={pair}>
              <Steps steps={prices.steps} />
              <Shot file="08-grille-prix.png" alt={guide.alt.prices} caption={prices.caption} />
            </div>
          </Section>

          <Section
            id="commandes"
            eyebrow={orders.eyebrow}
            title={orders.title}
            intro={orders.intro}
          >
            <Shot
              file="09-tableau-commandes.png"
              alt={guide.alt.board}
              caption={orders.boardCaption}
            />
            <div className={pair}>
              <Steps steps={orders.steps} />
              <Shot file="11-bat-envoye.png" alt={guide.alt.proofSent} caption={orders.caption} />
            </div>
            <div className={pair}>
              <Shot
                file="12-client-bat.png"
                alt={guide.alt.customer}
                caption={orders.customerCaption}
              />
              <div>
                <h3 className="text-lg font-semibold">{orders.customerTitle}</h3>
                <p className="mt-2 text-ink-soft">{orders.customerText}</p>
              </div>
            </div>
          </Section>

          <Section id="production" eyebrow={production.eyebrow} title={production.title}>
            <div className={pair}>
              <Steps steps={production.steps} />
              <Shot file="13-suivi.png" alt={guide.alt.follow} caption={production.caption} />
            </div>
            <Shot file="14-fiche.png" alt={guide.alt.sheet} caption={production.sheetCaption} />
          </Section>

          <Section
            id="emails"
            eyebrow={guide.emails.eyebrow}
            title={guide.emails.title}
            intro={guide.emails.intro}
          >
            <div className="overflow-x-auto rounded-xl border bg-white">
              <table className="w-full min-w-[560px] text-[15px]">
                <thead>
                  <tr className="border-b text-start text-xs tracking-wider text-ink-muted uppercase">
                    <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                      {guide.emails.columns.when}
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                      {guide.emails.columns.who}
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                      {guide.emails.columns.what}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(guide.emails.rows).map(([key, [when, who, what]]) => (
                    <tr key={key} className="border-b align-top last:border-0">
                      <td className="px-4 py-2.5">{when}</td>
                      <td className="px-4 py-2.5 font-semibold">{who}</td>
                      <td className="px-4 py-2.5">{what}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={note}>
              <Marked text={guide.emails.note} />
            </p>
          </Section>

          <Section
            id="lancement"
            eyebrow={guide.launch.eyebrow}
            title={guide.launch.title}
            intro={guide.launch.intro}
          >
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(guide.launch.items).map(([key, [title, text]]) => (
                <li key={key} className="rounded-xl border bg-white px-4 py-3">
                  <strong className="block font-heading">{title}</strong>
                  <span className="text-sm text-ink-soft">{text}</span>
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
              <Shot
                file="15-parametres.png"
                alt={guide.alt.settings}
                caption={guide.launch.settingsCaption}
              />
              <Shot
                file="16-realisations.png"
                alt={guide.alt.portfolio}
                caption={guide.launch.portfolioCaption}
              />
            </div>
          </Section>
        </div>

        <p className="mt-14 border-t pt-4 text-sm text-ink-muted">{guide.footer}</p>
      </div>
    </main>
  );
}
