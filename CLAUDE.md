# INK'OLORS — web-to-print site

Website for **INK'OLORS**, a print shop in Sfax, Tunisia (offset, digital, custom packaging,
large format, signage, displays). Customers configure a 2D print product through a form, or a
box / floor display in a 3D sur-mesure configurator, upload their artwork, and request a quote
(later: order online). The shop handles everything in a simple back office at `/admin`.

## Read before working

1. `docs/PLAN.md`: phases, the current task list, acceptance criteria. **Work only on the current phase.**
2. `docs/BRAND.md`: name, logo, colours, fonts, tone, contact details.
3. `docs/PRODUCT-FORMS.md`: the dynamic form system. This is the core of the app.
4. `docs/SUR-MESURE.md`: 3D box and floor-display configurators + custom quote requests. **Business priority.**
5. `docs/BACK-OFFICE.md`: the simple admin.
6. `docs/LANDING.md`: pages and French copy. Mockups: `docs/design/*.png`.
   `templates/*.html` are the same mockups as self-contained pages: open one (or read its markup) for exact
   copy, font sizes, spacing and radii. The page markup is the JSON string on line 232 of each file.
7. Data you import as-is: `seed/products.json`, `seed/portfolio.json`, `seed/configurator.json`. Images live in `public/`.

## Out of scope (do not build)

- **No 2D design editor** (no Fabric.js/Konva canvas, no free text/image layout).
  Customers upload a finished file, or tick "Création graphique par notre équipe".
  The only placement UI is in the 3D configurators: one uploaded image per face, moved and scaled.
- No 3D before Phase 2, and only in the sur-mesure configurators (`/sur-mesure/*`), lazy-loaded.

## Stack

- Next.js (latest stable, App Router, Server Actions), TypeScript `strict`.
- Tailwind CSS + shadcn/ui. Brand tokens from `docs/BRAND.md` go into the Tailwind theme / CSS variables.
- Forms: react-hook-form + zod. Zod schemas are **generated from** `seed/products.json`. Never hand-write a form per product.
  The engine is `lib/forms/` (`buildZodSchema`, `defaultValues`, `resolveOptions`, `quoteReasons`):
  the same schema validates in the browser and in the Server Action. Its issue messages are codes
  (`required`, `invalid`, `min`, `max`, `maxLength`, `maxFiles`, `rule`) for the renderer to translate.
  The renderer is `<ProductForm>` (`components/product-form/`); `/dev/formulaires/<slug>` previews
  any product's form in development.
- Dev-only pages (styleguide, form previews) check `devPagesEnabled()`: also on in a build made
  with `E2E=1`, which the e2e tests need. Locally: `E2E=1 pnpm build`, then `pnpm e2e`.
- Database: MariaDB / MySQL + Drizzle ORM (`mysql2`). Schema in `db/schema.ts`; after changing it run
  `pnpm db:generate` and commit the migration (CI fails otherwise). `pnpm db:migrate`, `pnpm db:seed`
  (safe to rerun). Dev runs MariaDB 10.4: no `JSON_ARRAYAGG` or `LATERAL`, so Drizzle relational
  queries with `with:` fail. Use joins. JSON columns use the `json()` helper in `db/schema.ts`.
- Auth: Better Auth (email + magic link; phone field on profile). Admin role for the shop.
  Config in `lib/auth.ts`; no self sign-up: the team is invited from /admin/utilisateurs (or
  `pnpm user:create` for the first admin).
  The proxy only checks that a session cookie exists: every back-office page calls
  `requireBackOffice()` and every server action `backOfficeAction()` (`lib/admin/guard.ts`, with
  `{ adminOnly: true }` for admin screens). A layout doesn't protect the pages under it.
- Back office (`app/[locale]/admin`, `lib/admin/`): French only. Its text is in
  `messages/back-office.fr.json`, read through `bt()` (`lib/admin/i18n.ts`), not next-intl, so public
  pages never load it; `/ar/admin/…` redirects to `/admin/…`. Every change goes through
  `logAction()` (audit log, shown as timelines and the Journal). Nothing is deleted: archive.
  Products and portfolio texts edited there get `schema_edited_at` / `texts_edited_at`, and
  `pnpm db:seed` then leaves them alone.
- Portfolio photos are never in `public/`: seeded ones come from `seed/photos/` (copied into private
  storage by `pnpm db:seed`), uploaded ones from the back office. `/media/portfolio/<name>` serves
  them to everyone once approved, to the team only before.
- e2e tests that need a session use `loginAs()` (`e2e/login.ts`); test data is named "E2E …" and
  removed by `e2e/cleanup.ts`. Never change real records (approvals, settings, products) in a test
  without putting them back exactly, and don't assume the seed's approvals: read them
  (`e2e/portfolio-data.ts`). The shop changes them in the back office.
- Placeholders still waiting for the shop: `docs/TO-CONFIRM.md` (update it when adding one).
- i18n: next-intl. Locales: `fr` (default), `ar` (RTL, `dir="rtl"`). Every UI string is in message files.
  Always import `Link` from `@/i18n/navigation`, never `next/link`: it turns prefetching off, because
  Next 16 prefetches the rewritten unprefixed French URLs in an endless loop.
  Text stored as `{ fr, ar }` (seed, database) goes through `localized()` (`lib/localized.ts`).
- Public pages live in `app/[locale]/(site)/`, whose layout adds the top bar, header, footer and
  mobile action bar. Their data (`getSiteData()`, `lib/site-data.ts`) is cached: code that changes
  settings or products must call `revalidateTag("settings")` / `revalidateTag("catalog")`.
  A dynamic route answers an unknown slug with status 200 (streaming has started before
  `notFound()`): prefer static route folders, or check the slug in `proxy.ts` and rewrite to the
  404 page, as done for `/produits/<slug>` (`lib/product-slugs.ts`, one-minute in-memory list).
  In a phone number inside a sentence, use `phoneInText()` (`lib/shop.ts`), or Arabic shows it backwards.
- Files: for now a private folder on the server (`STORAGE_DIR`, default `./storage`, never under
  `public/`), behind `lib/storage/` so S3-compatible storage (Cloudflare R2) can replace it later.
  Upload: `POST /api/uploads` → PUT to the signed URL it returns (max 200 MB). Read: only through
  `signedFileUrl()`, after checking `canReadUpload()`.
- Quote requests (`lib/quotes/`): every source (product forms, the custom-job form, the contact
  form, later the configurators) goes through `createQuoteRequest()`: reference `IO-2026-0001`,
  uploads attached by id, phone in E.164. The public server actions check everything again,
  with a honeypot (`website`) and a limit per IP (off when E2E=1). Emails are sent with `after()`:
  a failed email never loses a request. The shop's email goes to the `notifications.recipients`
  setting, or else to every active admin. `pnpm uploads:clean` (daily cron) deletes files never
  attached to a request or an order (files in a cart are kept as long as the cart, 30 days).
- Cart and orders (`lib/orders/`): the cart is rows in `cart_items` found by an httpOnly cookie;
  it holds choices, never prices: `loadCart()` re-checks every line against the product and
  prices it each time. Only a priced configuration goes in; "Sur devis" stays a quote request.
  `placeOrder()` (from the cart, or from an accepted quote through its signed link) rebuilds the
  lines on the server, refuses if the total the browser showed moved, and stores the order
  (`CMD-2026-0001`) with a copy of each product as ordered. Delivery fees are never in a total
  (confirmed by the shop). A server action that sets a cookie re-renders the page: the checkout
  clears the cart's count cookie in the browser instead.
- Customer account (`lib/account/`, `/compte`): nobody signs up; a customer's account is made by
  their first login link to the email of one of their orders or quote requests
  (`accountForLogin()`). Orders and requests are theirs by email (or `customer_id`). An order's
  page is open to its owner signed in, or to its signed link from the emails (`orderLink()`):
  every account action takes that access and checks it (`accessibleOrder()`). Files can be added
  or replaced until the BAT is approved (`filesOpen()`); nothing is deleted.
- Artwork (`lib/artwork/`): after an artwork PUT the server stores the file's _facts_ in
  `uploads.checks` (type from its first bytes, PDF boxes and pages with pdf-lib, image pixels and
  colours with sharp). The badges come from the pure `fileChecks` / `pagesCheck` against the
  chosen format, so they follow the form and the back office recomputes them. Never block on them.
  Thumbnails in the browser: pdf.js (`lib/artwork/thumbnails.ts`, loaded only for a PDF).
- Email: Resend (or SMTP). WhatsApp: `https://wa.me/21622500930` click-to-chat links, no API.
- 3D (Phase 2): three + @react-three/fiber + @react-three/drei, state in zustand. Read
  `docs/NOTES-3D.md` first (metres, hinges, printed face, on-demand rendering, snapshots). Box models
  are panel trees in `lib/box/models/` (sizes as formulas of L, W, H, t); `pnpm box:dieline <model> L W H [t]`
  writes a 1:1 SVG and PDF into `dielines/` for test prints. Box and display
  geometry are pure TypeScript in `lib/box/` and `lib/display/` (no React), shared by the 3D view,
  the SVG/PDF dieline and the server.
- Tests: Vitest (units: form schema → zod, pricing, box geometry, SVG snapshots), Playwright (main user flows + screenshots).

## Hard rules

- **Never invent prices.** If a product or option has no price in the database, show "Sur devis"
  and route it to a quote request. Prices are set by the shop in the admin.
- **Prices are computed on the server only.** The client sends the chosen options; the server
  validates them with the same zod schema and recomputes the total. Never trust a price from the browser.
- **Money is an integer number of millimes** (1 DT = 1000 millimes; the dinar has 3 decimals).
  Display it as `12,500 DT` (fr-TN format). VAT rate is a setting (default 19 %, confirm with the shop).
  Display prices TTC, show HT in the cart summary.
- Phone numbers: store E.164 (`+21622500930`), display `22 500 930`.
- Uploaded customer files are private (signed URLs, admin + owner only).
- Accessibility: labels on every field, keyboard-usable forms, alt text from `seed/portfolio.json`.
- Portfolio photos are public only with `clientApproved: true`: read them through `getPortfolio()`
  (`lib/portfolio.ts`), never straight from the table. `PORTFOLIO_PREVIEW_ALL=1` shows the rest in
  development only.
- Spell the brand **INK'OLORS** in logos/titles and **Ink'olors** in running text. Never "Inkolors" or "Ink colors".

## Way of working

- One task from `docs/PLAN.md` at a time. When done: `pnpm typecheck && pnpm lint && pnpm test`, then tick it in PLAN.md.
- For any UI change, run the Playwright screenshot script at 1440 px and 390 px wide, in `fr` and `ar`,
  and look at the images before saying the task is done: `pnpm screens /route …` with `pnpm dev`
  running (`--as <email>` logs in first, for `/admin` pages). It fails if a page scrolls sideways.
- Ask before adding a dependency that is not in the stack above.
- If something in the docs is unclear or a business fact is missing (prices, delays, machines),
  add it to "Open questions" in `docs/PLAN.md` and use a visible placeholder. Don't guess.
