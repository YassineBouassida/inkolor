# Brand: INK'OLORS

## Identity

| | |
|---|---|
| Name | **INK'OLORS** (titles, logo) · **Ink'olors** (running text) |
| Tagline on the logo | DIGITAL PRINTING |
| What they do | Imprimerie professionnelle — offset & numérique, packaging personnalisé |
| City | Sfax 3081, Tunisie |
| Phones | 22 500 930 · 24 909 906 (`+21622500930`, `+21624909906`) |
| WhatsApp | 22 500 930 (confirm which number is on WhatsApp) |
| Short description (FR, from the shop) | INK'OLORS est une entreprise spécialisée dans l'impression numérique. |

Missing, to confirm with the shop (keep visible placeholders until then): full street address,
opening hours, email, social links, list of machines, delivery zones and fees, payment methods.

## Logo

- `public/brand/logo-inkolors-light.jpg`: dark wordmark + purple/magenta swoosh, on white (360 px).
- `public/brand/logo-inkolors-purple.jpg`: version on purple background (150 px).
- Both are small JPGs. **Ask the shop for the vector file (AI, SVG or PDF).** Until then use the JPG,
  never upscale it beyond its size, and don't redraw the logo.
- The swoosh replaces the "C" of "COLORS". Keep clear space around the logo of at least the swoosh height.

## Colours

Sampled from the logo files. Use as CSS variables / Tailwind theme.

| Token | Hex | Use |
|---|---|---|
| `--brand-purple` | `#6C1878` | Primary: header CTA, links, purple sections (matches the purple logo background) |
| `--brand-purple-dark` | `#4A1052` | Hover, footer background |
| `--brand-magenta` | `#A0409A` | Accents, swoosh colour, highlights |
| `--brand-pink` | `#C9709F` | Soft accents, tags |
| `--ink` | `#1E1A21` | Main text (logo wordmark is near-black) |
| `--paper` | `#FAF7F4` | Page background (warm paper white) |
| `--line` | `#E7E1E8` | Borders |
| CMYK accents | `#00A3E0` `#E5007E` `#FFD100` `#1E1A21` | Only small decorative touches (a 4-colour strip, step numbers). A nod to printing; never large areas. |

Extra shades used by the mockups (`docs/design/`, `templates/`):

| Token | Hex | Use |
|---|---|---|
| `--brand-purple-mid` | `#8E2F88` | Eyebrow labels above headings (uppercase, letter-spaced) |
| `--purple-tint` | `#F4EEF5` | Chips, tabs, soft image backgrounds |
| `--on-purple-muted` | `#F3E8F2` | Secondary text on purple sections and the footer |
| `--ink-soft` | `#4B4450` | Intro paragraphs, card text |
| `--ink-muted` | `#5C5560` | Meta text, captions |
| `--line-strong` | `#D9D1DB` | Form field borders |

Contrast: white text on `--brand-purple` passes WCAG AA (10.3:1). All the text colours above pass AA
on `--paper` and white (lowest: `--brand-magenta` on paper, 5.3:1). Don't put `--brand-pink` text on white (3.3:1).

## Radius and shadows

From the mockups. Tailwind classes, from `app/globals.css`:

- Radius base `--radius: 10px`: `rounded-sm` 6 px, `rounded-md` 8 px (inputs, buttons), `rounded-lg` 10 px,
  `rounded-xl` 14 px (cards), `rounded-2xl` 18 px (large panels), `rounded-full` (pills, chips).
- `shadow-sm` `0 1px 4px rgb(0 0 0 / .08)`: cards at rest. `shadow-md` `0 1px 4px rgb(0 0 0 / .12)`: chips, controls.
  `shadow-lg` `0 8px 20px rgb(74 16 82 / .16)`: hovered cards (purple-tinted).

All tokens render on the dev-only `/styleguide` page.

## Typography

- Headings (Latin): **Outfit** (light geometric, close to the logo lettering), weights 500–700.
- Body (Latin): **Inter**, 400/500.
- Arabic: **Cairo** for headings and body.
- Load with `next/font`. Base size 16 px, body line height 1.6.

## Tone

- French first, simple and concrete; Arabic version for local customers.
- Short sentences, professional, warm. "Vous" form.
- Show the work: photos of real jobs over stock images. Speak in formats, papers, finishes and delays.
- No exaggerated claims ("le meilleur de Tunisie"). Concrete facts instead ("BAT avant impression", "retrait à l'atelier à Sfax").

## Photos

All in `public/portfolio/`, described in `seed/portfolio.json` (category, caption, alt).
They show real jobs for client brands. **Confirm with the shop that each client agrees to appear
on the site** before publishing. Flag `clientApproved: false` items in the admin.
