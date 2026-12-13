# INK'OLORS: build plan

**Current phase: 1**. Update this line when a phase is done. (Phase 0 left open: P0.1's CI run
on push waits for a GitHub remote; P0.7 Deploy skipped by the owner.)

Goal: a showcase + web-to-print site for INK'OLORS (Sfax). Customers fill a dynamic form for 2D
products, or design packaging and displays in **3D sur-mesure configurators** (like kobox.tn/sur-mesure),
upload their artwork, and send a quote request or order. The shop runs everything from a simple back office.

Visual reference: INK'OLORS mockups on the Design canvas (for humans: https://claude.ai/artifact/PewfTuJd12aisvgn6didbg):
home page, packaging category page, `/sur-mesure` page and the 3D box configurator.
The agent can't open that link: export the four pages as PNG into `docs/design/`
(`home.png`, `packaging.png`, `sur-mesure.png`, `configurateur-boites.png`) and compare screenshots against them.

Specs: `docs/PRODUCT-FORMS.md` (2D forms) · `docs/SUR-MESURE.md` (3D configurators + custom quotes,
**priority**) · `docs/BACK-OFFICE.md` (admin) · `docs/LANDING.md` (pages and copy) · `docs/BRAND.md`.

Estimates are working days for one developer using Claude Code.

| Phase | What ships | Days |
|---|---|---|
| 0 | Foundations | 3–5 |
| 1 | Showcase site, 2D product forms, custom-job quote form, file upload, **back office v1** → **first launch** | 27–40 |
| 2 | **Sur mesure**: box models + dieline generator, 3D folding box with artwork per face, adjustable floor display, quotes from configurators, configurator admin | 37–57 |
| 3 | Online ordering: prices, cart, checkout, customer account, BAT approval, production board, payment | 20–33 |
| — | Testing with the shop, SEO, polish (spread across phases) | 5–8 |
| | **Total** | **92–143** |

Milestones: first launch after about 6–9 weeks; sur-mesure configurators live about 7–11 weeks later;
online ordering after that. If the shop wants the configurators in the very first launch, merge
Phases 1 and 2 (about 3.5–5 months before going live).

---

## Phase 0: Foundations

- [ ] **P0.1 Project setup.** Next.js (App Router, TS strict), Tailwind, shadcn/ui, ESLint, Prettier, Vitest, Playwright, pnpm scripts (`dev`, `typecheck`, `lint`, `test`, `e2e`, `db:migrate`, `db:seed`, `screens`).
  *Done when:* CI runs typecheck + lint + tests on every push.
- [x] **P0.2 Brand tokens.** Colours, fonts (Outfit, Inter, Cairo via `next/font`), radius, shadows from `docs/BRAND.md` into Tailwind theme + CSS variables. A `/styleguide` dev page shows them.
- [x] **P0.3 i18n.** next-intl with `fr` (default, no prefix) and `ar` (`/ar`, `dir="rtl"`). Use logical CSS properties (`ms-`, `me-`, `ps-`…) everywhere.
  *Done when:* switching language flips layout correctly on the styleguide page.
- [x] **P0.4 Database.** MariaDB / MySQL + Drizzle. Tables: `users`, `products` (schema JSON, version), `product_prices`, `config_models`, `config_sizes`, `config_settings`, `portfolio_items`, `quote_requests`, `quote_lines`, `uploads`, `settings`, `audit_log`. Seed imports `seed/products.json`, `seed/portfolio.json`, `seed/configurator.json`.
- [x] **P0.5 Auth.** Better Auth: magic link; roles `admin`, `staff`, `customer`. `/admin` protected by middleware.
- [x] **P0.6 Storage.** Private folder on the server for now (owner's decision; R2 later behind the same
  `lib/storage/` API), signed PUT upload route, private reads through signed URLs. Max 200 MB per file.
- [ ] ~~**P0.7 Deploy.**~~ *Skipped for now (owner's decision, 2026-12-09): no deploy work until asked.* Preview deploy per branch, production on the main branch. Env vars documented in `.env.example`.
- [x] **P0.8 Screenshot script.** `pnpm screens <route>` saves Playwright screenshots at 1440 and 390 px, fr and ar, into `.screens/`.

## Phase 1: Showcase + 2D forms + quotes + back office v1 (first launch)

- [x] **P1.1 Layout.** Top bar, sticky header with mega menu built from product categories + "Sur mesure" link, footer, mobile sticky bar (Appeler / WhatsApp / Devis). Contact details read from `settings`.
- [x] **P1.2 Home page.** All sections from `docs/LANDING.md` (including the Sur mesure band right after Services), matching the mockup. Real photos from `public/portfolio/`.
  *Done when:* screenshots at both widths match the mockup structure; Lighthouse mobile performance ≥ 90.
- [x] **P1.3 Category landing pages.** `/[category]` template from LANDING.md for packaging, grand-format, etiquettes, impression.
- [x] **P1.4 Portfolio.** `/realisations` grid + filter chips + lightbox. Only `clientApproved` items are public.
- [x] **P1.5 Form engine: types and validation.** Types from `docs/PRODUCT-FORMS.md`, `resolveOptions()`, `buildZodSchema()`, `showIf`, `rules`.
  *Done when:* unit tests cover every product in the seed (valid defaults pass; each rule fails when broken).
- [x] **P1.6 Form engine: renderer.** `<ProductForm>` with all field types, sticky price/quote box, `forcesQuote` logic. Works in RTL.
- [x] **P1.7 Format preview.** SVG preview per `preview.shape` with trim, bleed, safe zones and dimensions; shows the uploaded file's thumbnail.
- [x] **P1.8 Catalogue pages.** `/produits` and `/produits/[slug]` (form + preview + file rules + FAQ). In Phase 1 every product shows "Sur devis".
- [x] **P1.9 Artwork upload.** Presigned upload, pdf.js thumbnail, server checks (type, page size vs trim + bleed, page count, image DPI) shown as badges. Never blocks.
- [x] **P1.10 Quote requests.** From a product form, the contact form, and the **generic custom-job form** (`projet-sur-mesure`). Reference number, emails to customer and shop, "Continuer sur WhatsApp" with a prefilled message. Rate limit + honeypot. Data model from `docs/SUR-MESURE.md` §5 so configurators plug in later.
- [x] **P1.11 Page `/sur-mesure` (first version).** Hero, 4 steps, chooser cards for the two configurators marked "Bientôt" (link to the generic form for now), generic form, inspiration photos (`docs/SUR-MESURE.md` §1).
- [x] **P1.12 Back office v1** (`docs/BACK-OFFICE.md`): dashboard, **Demandes de devis** (list, detail, price lines, **PDF quote** + email, status, internal notes), Réalisations, Produits (enable/disable, edit labels), Clients, Paramètres, Utilisateurs, audit log. Usable on a phone.
  Later: drag-and-drop order (up / down buttons now), editing form options from the admin (seed
  for now), notes on customers, the optional 8:00 summary email; Arabic in the PDF (open question 16).
- [ ] **P1.13 Launch checks.** SEO (titles, meta, sitemap, robots, JSON-LD; the home page's Open Graph
  image from LANDING.md uses the packaging photo, so it waits for that client's approval; `SITE_URL`
  set to the real domain, or canonical links point at localhost; it is also the base of the
  back-office link in the shop's email), a daily cron for `pnpm uploads:clean`, at least one admin
  account (it gets the "new request" emails until the recipients setting is filled), 404/500 pages, unapproved
  portfolio photos moved out of `public/` (the site never links them, but their URL still works), legal pages, analytics, all **[À confirmer]** placeholders reviewed with the shop.
  Done in code (2026-12-12): sitemap, robots, Open Graph brand card, 404 and 500 pages, legal pages,
  photos moved to private storage (`seed/photos/` → `/media/portfolio`), link and image checker,
  the placeholder list in `docs/TO-CONFIRM.md`. Left for launch day: `SITE_URL`, the cron, the
  first admin, analytics (question 17), the review of `docs/TO-CONFIRM.md` with the shop.

## Phase 2: Sur mesure, 3D configurators (priority)

Full spec: `docs/SUR-MESURE.md`. Stack additions: `three`, `@react-three/fiber`, `@react-three/drei`, `zustand`, `pdfkit` (dieline PDF).

- [x] **P2.1 3D warm-up.** A `/dev/3d` playground: one cardboard panel with a texture, one hinge animated by a slider, CameraControls presets, snapshot to PNG. Write down in `docs/NOTES-3D.md` what was learned (units, pivots, textures). *(The developer is new to Three.js: keep this small and explicit.)*
- [ ] **P2.2 Box geometry + dieline.** `lib/box/`: panel-tree models for `mailer-0427`, `rsc-0201`, `etui-tuck`; `layoutFlat`, `dieline`, `toSVG`, `toPDF`.
  *Done when:* unit + SVG snapshot tests pass; the shop prints one dieline per model at 1:1 and confirms it folds.
  Code done (2026-12-12), tests pass. Waiting for the shop: print `pnpm box:dieline` for one size per model at
  100 %, fold it, and report what to change (allowances, flap and tuck sizes, glue flap width).
- [x] **P2.3 3D folding box.** R3F viewer built from the same model: fold slider (à plat → fermée → ouverte), kraft/white materials inside and outside, camera presets, "Plan de découpe" tab with SVG download, PNG snapshot.
- [x] **P2.4 Artwork on each face.** Upload per face (image or PDF via pdf.js), position/scale/rotation on a 2D face preview, `CanvasTexture` per face, highlight of selected print zones.
- [x] **P2.5 Box configurator `/sur-mesure/boites`.** 7 steps (dimensions with activity filters, search and "trouver ma boîte", quantity in packs, board, print zones, print type, artwork, contact), live unit price + total TTC/HT or "Sur devis", URL-shareable state, mobile layout.
- [x] **P2.6 Floor display `/sur-mesure/presentoir`.** `lib/display/` geometry, R3F viewer (À plat ↔ Monté), 8 steps (dimensions, shelves, base, load advice, colour, artwork per face, quantity, contact), dimensioned SVG drawing for the quote.
- [ ] **P2.7 Quotes from configurators.** Submit config + snapshot; server regenerates the dieline from `config`; emails + WhatsApp; appears in back office with source Boîte 3D / Présentoir 3D. (The box configurator's "Envoyer ma demande de devis" is disabled until then, with a note sending people to WhatsApp: enable it and drop that note.)
- [ ] **P2.8 Back office: configurator.** `/admin/configurateur` (models on/off, sizes + prices brun/blanc, print and quantity settings, display ranges, info texts); read-only 3D viewer and dieline SVG/PDF downloads in the quote detail.
- [ ] **P2.9 Validation with the shop.** One real job per model from configurator to cut sample; fix geometry and copy. Switch `/sur-mesure` chooser cards from "Bientôt" to live, remove `robots: noindex` from the configurator pages and add them to the sitemap.

## Phase 3: Online ordering

- [ ] **P3.1 Pricing engine.** `price()` for grid and area modes + add-ons + express surcharge, in millimes, server-side. Empty cell → quote. Unit tests with fixture tables.
- [ ] **P3.2 Price admin.** Per-product table editor + CSV import/export.
- [ ] **P3.3 Cart & checkout.** Options summary and files per item; contact + company (matricule fiscal optional); pickup or delivery; payment: cash, bank transfer or D17 (upload proof), optional deposit percentage. Accepted quotes can be turned into an order.
- [ ] **P3.4 Customer account.** Orders and quotes, upload/replace files, **approve or reject the BAT** with comment, reorder.
- [ ] **P3.5 Back office: orders.** Kanban (Nouvelle → Fichier à vérifier → BAT envoyé → BAT validé → En production → Prête / Expédiée → Livrée), BAT upload, print files, order sheet, payment status, status emails.
- [ ] **P3.6 Online payment.** Konnect or Flouci (to confirm with the shop), webhook-confirmed, test mode first.
- [ ] **P3.7 Deeper file checks + templates.** Fonts embedded, cut line for custom-shape stickers (Ghostscript worker); downloadable PDF templates per product/format.

---

## Open questions for the shop

Blocking for launch are marked ⚠️.

1. ⚠️ Vector logo (AI, SVG or PDF).
2. ⚠️ Street address, opening hours, email, which number is on WhatsApp, social links.
3. ⚠️ Permission to show each client's work in the portfolio.
4. ⚠️ Products, papers, formats and finishes really offered (edit `seed/products.json`).
5. Machine list for the "L'atelier" section.
6. Standard and express delays per product.
7. Delivery zones, fees and carrier; pickup hours.
8. Payment methods and deposit policy (for example 50 % at BAT).
9. Prices per product (Phase 3), or which products stay "Sur devis".
10. Arabic copy review by a native speaker.
11. Packaging: minimum quantities, and confirm prototypes before production are offered (the copy says so).
12. Domain name, hosting account, sender email and a Resend account (or SMTP details): login links
    can't be emailed in production without it. Customer files are kept on the server's disk, so the
    host must be a server with a persistent disk (not serverless) and a backup of that folder. Which database the host runs (MariaDB or MySQL, and
    the version): dev and CI use MariaDB 10.4, which is end-of-life; 10.6+ or MySQL 8 would be better.
13. Sur mesure (Phase 2): the shop's **standard box sizes** and board grades per model, prices per size (brun/blanc), sérigraphie prices, plate fee, floor display size ranges and max load. The values in `seed/configurator.json` are placeholders.
    How sérigraphie is priced is assumed, to confirm (`lib/box-config/price.ts`): a price per
    piece **per colour and per printed face** (a higher one below the small-run quantity), and a
    plate (cliché) fee per colour and per face, free from a set quantity. Until the shop enters
    these prices, every printed box shows "Sur devis".
14. Quote PDF: matricule fiscal, bank details text, validity period, general conditions.
15. Footer colour (for the owner, not the shop): BRAND.md and LANDING.md say dark purple `#4A1052`; the mockups
    use `#6C1878` for the footer and `#4A1052` only for the top bar. Docs win until decided.
16. Quote PDF in Arabic script (for the owner, not the shop): the PDF uses the standard PDF fonts,
    which can't draw Arabic, so a customer name typed in Arabic shows as "????" (the back office and
    emails are fine). Fix: add `@pdf-lib/fontkit` and embed an Arabic font (Cairo, already used on
    the site); needs approval as a new dependency.
17. Analytics (owner and shop): none today, and the privacy page says so. A privacy-friendly tool
    without cookies (Plausible, Umami) needs no consent banner; Google Analytics would need one and
    a change to the privacy page.
18. Data protection (shop, with its accountant or lawyer): whether the customer data collected by
    the forms must be declared to the INPDP (organic law 2004-63), and how long it is kept.

## How to drive Claude Code with this plan

- Start each session with: *"Read CLAUDE.md and docs/PLAN.md. Do task P1.5 only. Plan first, then implement."*
- One task per session or per commit. Tick the box in this file when the task's "Done when" is met.
- For UI tasks, ask it to run `pnpm screens` and check the images against `docs/design/`.
- For 3D tasks, ask it to screenshot each camera preset and fold state, and look at them before saying done.
- Answers to open questions go into `docs/BRAND.md` / `seed/*.json`, then remove them from the list.
