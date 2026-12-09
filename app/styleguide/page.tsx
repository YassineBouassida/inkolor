import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";

// Dev-only page listing the brand tokens from docs/BRAND.md as they render in the app.

export const metadata: Metadata = {
  title: "Styleguide · INK'OLORS",
  robots: { index: false, follow: false },
};

const brandColors = [
  {
    token: "--brand-purple",
    className: "bg-brand-purple",
    hex: "#6C1878",
    use: "Primaire : CTA, liens, sections violettes",
  },
  {
    token: "--brand-purple-dark",
    className: "bg-brand-purple-dark",
    hex: "#4A1052",
    use: "Survol, fond du footer",
  },
  {
    token: "--brand-purple-mid",
    className: "bg-brand-purple-mid",
    hex: "#8E2F88",
    use: "Surtitres (maquettes)",
  },
  {
    token: "--brand-magenta",
    className: "bg-brand-magenta",
    hex: "#A0409A",
    use: "Accents, swoosh, focus",
  },
  {
    token: "--brand-pink",
    className: "bg-brand-pink",
    hex: "#C9709F",
    use: "Accents doux, tags (jamais en texte sur blanc)",
  },
  {
    token: "--purple-tint",
    className: "bg-purple-tint",
    hex: "#F4EEF5",
    use: "Puces, surfaces douces (maquettes)",
  },
  {
    token: "--on-purple-muted",
    className: "bg-on-purple-muted",
    hex: "#F3E8F2",
    use: "Texte secondaire sur violet (maquettes)",
  },
  { token: "--ink", className: "bg-ink", hex: "#1E1A21", use: "Texte principal" },
  {
    token: "--ink-soft",
    className: "bg-ink-soft",
    hex: "#4B4450",
    use: "Paragraphes d'intro (maquettes)",
  },
  {
    token: "--ink-muted",
    className: "bg-ink-muted",
    hex: "#5C5560",
    use: "Méta, légendes (maquettes)",
  },
  { token: "--paper", className: "bg-paper", hex: "#FAF7F4", use: "Fond de page" },
  { token: "--line", className: "bg-line", hex: "#E7E1E8", use: "Bordures" },
  {
    token: "--line-strong",
    className: "bg-line-strong",
    hex: "#D9D1DB",
    use: "Bordures des champs (maquettes)",
  },
];

const cmykColors = [
  { token: "--cmyk-cyan", className: "bg-cmyk-cyan", hex: "#00A3E0" },
  { token: "--cmyk-magenta", className: "bg-cmyk-magenta", hex: "#E5007E" },
  { token: "--cmyk-yellow", className: "bg-cmyk-yellow", hex: "#FFD100" },
  { token: "--cmyk-key", className: "bg-cmyk-key", hex: "#1E1A21" },
];

const semanticColors = [
  { name: "background", className: "bg-background" },
  { name: "card", className: "bg-card" },
  { name: "primary", className: "bg-primary" },
  { name: "secondary", className: "bg-secondary" },
  { name: "muted", className: "bg-muted" },
  { name: "accent", className: "bg-accent" },
  { name: "destructive", className: "bg-destructive" },
  { name: "border", className: "bg-border" },
  { name: "input", className: "bg-input" },
  { name: "ring", className: "bg-ring" },
];

const radii = [
  { name: "rounded-sm", className: "rounded-sm", px: "6 px" },
  { name: "rounded-md", className: "rounded-md", px: "8 px" },
  { name: "rounded-lg", className: "rounded-lg", px: "10 px" },
  { name: "rounded-xl", className: "rounded-xl", px: "14 px" },
  { name: "rounded-2xl", className: "rounded-2xl", px: "18 px" },
  { name: "rounded-full", className: "rounded-full", px: "pilule" },
];

const shadows = [
  { name: "shadow-sm", className: "shadow-sm", use: "Cartes au repos" },
  { name: "shadow-md", className: "shadow-md", use: "Puces, contrôles" },
  { name: "shadow-lg", className: "shadow-lg", use: "Cartes au survol" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function StyleguidePage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto w-full max-w-6xl space-y-14 px-4 py-12 sm:px-8">
      <header className="space-y-3">
        <div className="flex h-1.5 w-32 overflow-hidden rounded-full" aria-hidden>
          {cmykColors.map((c) => (
            <span key={c.token} className={`flex-1 ${c.className}`} />
          ))}
        </div>
        <p className="text-xs font-semibold tracking-widest text-brand-purple-mid uppercase">
          Développement
        </p>
        <h1 className="text-4xl font-bold">Styleguide INK&apos;OLORS</h1>
        <p className="max-w-2xl text-ink-soft">
          Les tokens de <code>docs/BRAND.md</code> tels qu&apos;ils s&apos;affichent dans
          l&apos;application.
        </p>
      </header>

      <Section title="Logo">
        <div className="flex flex-wrap items-end gap-6">
          <div className="rounded-xl border bg-white p-4">
            <Image
              src="/brand/logo-inkolors-light.jpg"
              alt="INK'OLORS Digital Printing"
              width={180}
              height={180}
            />
          </div>
          <Image
            src="/brand/logo-inkolors-purple.jpg"
            alt="INK'OLORS Digital Printing, version sur fond violet"
            width={150}
            height={150}
            className="rounded-xl"
          />
        </div>
        <p className="text-sm text-ink-muted">
          JPG provisoires : ne jamais agrandir au-delà de la taille d&apos;origine (360 px et 150
          px). Fichier vectoriel à demander à l&apos;imprimerie.
        </p>
      </Section>

      <Section title="Couleurs de la marque">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brandColors.map((c) => (
            <li key={c.token} className="flex gap-3 rounded-xl border bg-card p-3">
              <span className={`size-14 shrink-0 rounded-lg border ${c.className}`} />
              <div className="min-w-0 text-sm">
                <p className="font-mono font-medium">{c.token}</p>
                <p className="font-mono text-ink-muted">
                  {c.hex} · {c.className}
                </p>
                <p className="text-ink-soft">{c.use}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-2">
          <h3 className="font-semibold">Accents CMJN (petites touches uniquement)</h3>
          <ul className="flex flex-wrap gap-3">
            {cmykColors.map((c) => (
              <li key={c.token} className="flex items-center gap-2 text-sm">
                <span className={`size-6 rounded-full ${c.className}`} />
                <span className="font-mono">
                  {c.token} {c.hex}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section title="Tokens shadcn/ui">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {semanticColors.map((c) => (
            <li key={c.name} className="space-y-1 text-sm">
              <span className={`block h-12 rounded-lg border ${c.className}`} />
              <span className="font-mono">{c.name}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Typographie">
        <div className="space-y-3 rounded-xl border bg-card p-6">
          <p className="font-mono text-xs text-ink-muted">Outfit · titres</p>
          <p className="text-5xl font-bold">Imprimerie à Sfax</p>
          <p className="text-3xl font-semibold">Packaging personnalisé</p>
          <p className="text-xl font-medium">Offset, numérique, grand format</p>
          <p className="pt-4 font-mono text-xs text-ink-muted">Inter · texte, 16 px / 1,6</p>
          <p className="max-w-prose">
            Choisissez un format, un papier et une finition, envoyez votre fichier : nous vérifions
            tout et vous envoyons un BAT avant impression. Retrait à l&apos;atelier à Sfax.
          </p>
          <p className="max-w-prose font-medium">Inter 500 : prix, quantités, délais.</p>
        </div>
        <div lang="ar" dir="rtl" className="space-y-3 rounded-xl border bg-card p-6">
          <p className="font-mono text-xs text-ink-muted">Cairo · العناوين والنصوص</p>
          <h3 className="text-4xl font-bold">مطبعة احترافية في صفاقس</h3>
          <p className="max-w-prose">
            اختر المقاس والورق والتشطيب، ثم أرسل ملفك: نتحقق من كل شيء ونرسل لك نموذجًا للموافقة قبل
            الطباعة.
          </p>
        </div>
      </Section>

      <Section title="Rayons">
        <ul className="flex flex-wrap gap-4">
          {radii.map((r) => (
            <li key={r.name} className="space-y-1 text-center text-sm">
              <span
                className={`block size-20 border-2 border-brand-purple bg-purple-tint ${r.className}`}
              />
              <span className="block font-mono">{r.name}</span>
              <span className="block text-ink-muted">{r.px}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Ombres">
        <ul className="flex flex-wrap gap-6">
          {shadows.map((s) => (
            <li key={s.name} className={`w-44 rounded-xl bg-card p-5 text-sm ${s.className}`}>
              <p className="font-mono font-medium">{s.name}</p>
              <p className="text-ink-muted">{s.use}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Boutons">
        <div className="flex flex-wrap gap-3">
          <Button>Demander un devis</Button>
          <Button variant="secondary">Voir les réalisations</Button>
          <Button variant="outline">Appeler</Button>
          <Button variant="ghost">Annuler</Button>
          <Button variant="link">En savoir plus</Button>
          <Button variant="destructive">Supprimer</Button>
        </div>
      </Section>

      <Section title="Sections violettes">
        <div className="rounded-2xl bg-brand-purple p-8 text-white">
          <p className="text-2xl font-semibold">Sur mesure</p>
          <p className="mt-2 max-w-prose text-on-purple-muted">
            Choisissez un modèle, entrez vos dimensions et voyez votre boîte en 3D.
          </p>
        </div>
      </Section>
    </main>
  );
}
