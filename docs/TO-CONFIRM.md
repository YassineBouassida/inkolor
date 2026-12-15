# What the shop still has to confirm

Every "[À confirmer]" placeholder visible on the site or in the quote PDF, sorted by how it gets
fixed. Go through it with the shop before launch (PLAN.md, P1.13). The open questions in PLAN.md
say *why* each one is missing; this list says *where* it shows.

## 1. The shop can fill these in itself: back office → Paramètres

| What | Shows on | Today |
|---|---|---|
| Street address | Top of the contact section, footer, Mentions légales | "[rue à confirmer]" |
| Opening hours (FR and AR) | Contact section, footer | "[à confirmer]" |
| Shop email | Contact section, Mentions légales, Confidentialité | "[à confirmer]" |
| Social links (Facebook, Instagram…) | Footer (hidden while empty) | none |
| Who gets the "new request" emails | Emails | every active admin |
| Quote PDF: validity, delays, payment, conditions, legal footer (matricule fiscal, RIB) | Every quote PDF | "[À confirmer par l'atelier]" (validity: 30 days) |
| Sur mesure (back office → Configurateur): standard box sizes, their prices brun/blanc, sérigraphie and plate prices, pack sizes, accepted custom sizes, the floor display's ranges | Box and display configurators | placeholder sizes, every price "Sur devis" |
| Sur mesure info texts: délais, livraison, paiement (Configurateur) | Under the configurators' summary | "[À confirmer par l'atelier]" |
| Checkout payment (Paramètres → Commandes et paiement): bank details (RIB) for a transfer, D17 details, deposit percentage | Checkout, "Commande envoyée", the order email | "[Coordonnées à confirmer par l'atelier…]", no deposit |

## 2. Texts to change in the code (messages/fr.json and messages/ar.json)

Give the developer the answer; the Arabic needs the same change.

| Key | Shows on | Placeholder |
|---|---|---|
| `Home.hero.points.pickup` | Home hero | "[livraison à confirmer]" |
| `Home.steps.items.receive.text` | Home and category steps | "[zones à confirmer]" |
| `Home.workshop.machines` | Home, L'atelier | "[Liste des machines à confirmer]" |
| `Home.faq.items.delays.a` | Home FAQ | delays |
| `Home.faq.items.payment.a` | Home FAQ | "espèces, virement, D17, carte…" |
| `Home.faq.items.delivery.a` | Home FAQ | delivery outside Sfax |
| `Home.contact.mapPlaceholder` | Contact section | the map waits for the street address |
| `Category.faq.delays.a` | Every category page and product page FAQ | delays |
| `Category.faq.minimum.a` | Packaging FAQ | minimum quantity |
| `Legal.legalNotice.sections.publisher.body` | Mentions légales | legal form, matricule fiscal / RNE, publication manager |
| `Legal.legalNotice.sections.hosting.body` | Mentions légales | host's name and address (known once hosting is chosen) |
| `Legal.privacy.sections.recipients.body` | Confidentialité | host's name |
| `Legal.privacy.sections.retention.body` | Confidentialité | how long requests and files are kept |

## 3. Data and decisions (seed files or the owner)

- Products, papers, formats and finishes really offered: `seed/products.json` (open question 4).
- Online orders (P3.3): delivery zones, fees and delays (open question 7). Until then a delivery
  fee is never in a total: the checkout and the order email say the shop confirms it. Whether
  the shop wants a deposit, and for which payment methods (open question 8): one percentage for
  every order today, asked before production.
- Client approval for each portfolio photo: back office → Réalisations (open question 3). The
  home page share image (Open Graph) uses the packaging photo once its client agrees; until then
  it is a plain brand card.
- Sur mesure: whether sérigraphie is priced per colour **and per printed face**, as assumed
  (open question 13); the sizes and prices themselves go in back office → Configurateur.
- Box and floor display artwork: the dashed safe zone on each face is 3 mm from its edges (the
  same as the bleed: `components/box/box-artwork.tsx`, and the display's PDF templates in
  `lib/display/template.ts`); the shop may want more on corrugated board.
- Floor display (P2.6): the ranges in `seed/configurator.json`, the load advice per shelf, and the
  shapes drawn in 3D (arched header, side tops, tilted shelves at 10°, a 6 cm recessed plinth,
  boards 5 mm thick) are indicative: the shop draws the production plan.
- Analytics: which tool, if any (open question 17). The privacy page says there is none today.
- Data protection: whether the shop must declare its customer data to the INPDP (open question 18).
- Arabic copy review by a native speaker (open question 10), legal pages included.
