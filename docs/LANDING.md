# Landing pages

Visual reference: `docs/design/home.png`, `packaging.png`, `sur-mesure.png`, `configurateur-boites.png`
(exported from the Design canvas linked in PLAN.md). The packaging page shows a dynamic product form;
the configurator mockup shows the 3D box screen (built with CSS 3D in the mockup, React Three Fiber in the site).
Copy below is final French unless marked **[À confirmer]**: keep those as visible placeholders.
Arabic: translate from the message files, then have a native speaker check before launch.

## Home page `/` (and `/ar`)

### SEO
- `<title>`: INK'OLORS · Imprimerie à Sfax | Offset, numérique, packaging
- Meta description: Imprimerie professionnelle à Sfax : cartes de visite, flyers, stickers, packaging personnalisé, grand format et covering. Devis rapide et BAT avant impression.
- JSON-LD `LocalBusiness` (`PrintShop` is not a schema.org type; use `LocalBusiness`): name INK'OLORS, telephone both numbers, address `{ addressLocality: "Sfax", postalCode: "3081", addressCountry: "TN" }`, logo, image (portfolio featured items).
- Open Graph image: 1200 × 630 built from the packaging photo + logo.

### 0. Top bar (thin, purple)
`22 500 930 · 24 909 906` (tel: links) · WhatsApp · Sfax 3081 · language switch `FR | العربية`

### 1. Header (sticky, white)
Logo · Produits (mega menu by category, from `seed/products.json`) · **Sur mesure** · Réalisations · Packaging · Grand format · L'atelier · Contact · button **Demander un devis**

### 2. Hero
- Eyebrow: Imprimerie professionnelle à Sfax
- H1: **Imprimez vos idées, de la carte de visite au covering.**
- Text: Offset et numérique, packaging personnalisé, grand format et PLV. Configurez votre produit en ligne, envoyez votre fichier, validez le BAT : on s'occupe du reste.
- Buttons: **Configurer un produit** (primary, → `/produits`) · **Créer sur mesure en 3D** (secondary, → `/sur-mesure`) · links "Demander un devis" · "WhatsApp 22 500 930"
- Three reassurance points: BAT avant chaque impression · Offset & numérique · Retrait à l'atelier ou livraison **[livraison à confirmer]**
- Visual: mosaic of 3 real photos with small caption chips: olive-oil boxes (Packaging, tall on the left), van (Covering), gold stickers (Stickers).

### 3. Services (6 cards, icon + title + one line, each links to its category)
| Title | Line |
|---|---|
| Impression offset | Grands tirages, couleurs constantes, prix dégressifs. |
| Impression numérique | Petites séries, délais courts, personnalisation. |
| Packaging personnalisé | Étuis, boîtes et coffrets à vos dimensions. |
| Grand format & covering | Bâches, adhésifs, habillage de véhicules et de kiosques. |
| Étiquettes & stickers | Toutes formes, en planches ou en rouleau, dorure possible. |
| PLV & signalétique | Présentoirs, habillage de linéaires, lettres en relief. |

### 3b. Sur mesure band (purple background, right after Services: business priority)
- Eyebrow: Sur mesure · configurateurs 3D
- H2: Votre packaging et vos présentoirs, conçus en 3D
- Text: Choisissez un modèle, entrez vos dimensions, ajoutez votre logo : l'aperçu 3D et le plan de découpe se mettent à jour en direct. Vous recevez ensuite le devis de l'atelier.
- Two white cards: **Boîtes & caisses** (→ `/sur-mesure/boites`) · **Présentoir de sol** (→ `/sur-mesure/presentoir`), each "Configurer en 3D →". Link: Un autre projet ? Décrivez-le → (`/sur-mesure#projet`).
- Right: a live mini 3D preview of a kraft box with "VOTRE LOGO", lid half open, tabs 3D / Plan de découpe, chip "Prix indicatif ou sur devis". In the real site: the same R3F viewer component, auto-rotating slowly, no controls.
- Before Phase 2 ships: same band, cards link to `/sur-mesure` and say "Bientôt".

### 4. Produits populaires
8 cards from the seed: cartes de visite, flyers, stickers, affiches, roll-up, brochures & catalogues, menus de restaurant, bâches.
Each: format preview illustration, name, "À partir de X DT" **only if a price exists**, otherwise "Sur devis", link "Configurer →".

### 5. Nos réalisations
- H2: Nos réalisations · Text: Quelques projets sortis de notre atelier.
- Filter chips from `seed/portfolio.json` categories (Tout, Packaging, Grand format, PLV, Étiquettes, Impression, Signalétique).
- Masonry grid (real aspect ratios from the JSON), lightbox with title + caption. Home shows `featured` items, `/realisations` shows all.
- Only items with `clientApproved: true` are public. The admin toggles this.

### 6. Comment ça marche (4 numbered steps; step numbers in the CMYK accent colours)
1. **Configurez**: Choisissez le format, le papier, les finitions et la quantité. Le prix s'affiche tout de suite.
2. **Envoyez votre fichier**: PDF, AI ou image haute définition. Pas de fichier ? Notre graphiste s'en charge.
3. **Validez le BAT**: Nous vérifions votre fichier et vous envoyons une épreuve. Rien n'est imprimé sans votre accord.
4. **Recevez votre commande**: Retrait à l'atelier à Sfax ou livraison **[zones à confirmer]**.

### 7. (Removed) The packaging band was replaced by the Sur mesure band (3b).

### 8. L'atelier
- Photo: digital cutting table.
- H2: Un atelier équipé, de l'impression à la finition
- Text: Impression offset et numérique, découpe numérique, façonnage : vos projets sont produits et finis chez nous, à Sfax.
- Machine list: **[Liste des machines à confirmer]** (the shop's text says "Nous disposons de machines…", so get the list).

### 9. Ils nous font confiance
Client names (text, not logos) of approved portfolio items only. Hide the section if fewer than 4.

### 10. FAQ (accordion)
- **Quels fichiers acceptez-vous ?** PDF de préférence, AI, EPS, ou images JPG/PNG en haute définition. Prévoyez des fonds perdus : chaque produit indique ses règles et propose un gabarit.
- **Je n'ai pas de fichier, pouvez-vous le créer ?** Oui. Choisissez « Création graphique par notre équipe » : un graphiste vous contacte.
- **Pouvez-vous fabriquer un emballage à mes dimensions ?** Oui. Configurez votre boîte en 3D sur la page Sur mesure, ou décrivez votre projet : nous vous envoyons un devis.
- **Qu'est-ce qu'un BAT ?** Le bon à tirer est une épreuve de votre fichier que vous validez avant l'impression. Rien n'est imprimé sans votre accord.
- **Quels sont les délais ?** **[À confirmer par l'atelier]**
- **Comment payer ?** **[À confirmer : espèces, virement, D17, carte…]**
- **Livrez-vous en dehors de Sfax ?** **[À confirmer]**

### 11. Contact
- H2: Parlons de votre projet
- Phones (tel:), WhatsApp button, address Sfax 3081 **[rue à confirmer]**, hours **[à confirmer]**, map embed.
- Short form: Nom, Téléphone, Produit (select), Message, Fichier (optional) → creates a quote request.

### 12. Footer (dark purple)
Logo (purple version), one-line description, product categories, Réalisations, Contact, legal pages, social links **[à confirmer]**.

### Mobile
- Hero photos become a horizontal swipe row under the text.
- Sticky bottom bar: **Appeler** · **WhatsApp** · **Devis**.
- Services 2 columns, products 2 columns, portfolio 2-column masonry.

### Performance
LCP < 2.5 s on 4G: `next/image` with real sizes, hero photos preloaded, AVIF/WebP, no carousel library.

## Sur mesure page `/sur-mesure`

Spec and copy in `docs/SUR-MESURE.md` §1: hero, 4 steps, chooser "Que souhaitez-vous créer ?" (Boîtes & caisses, Présentoir de sol), generic custom-job form, inspiration photos. In Phase 1 the chooser cards say "Bientôt" and open the generic form.

## Category landing pages (same template, for SEO and ads)

Route `/[category]`, e.g. `/packaging`, `/grand-format`, `/etiquettes`, `/impression`.

1. Hero: category title, one-line promise, best category photo, CTAs "Configurer" / "Demander un devis".
2. Products of the category (cards from the seed).
3. Portfolio filtered on the category.
4. "Comment ça marche" (shared component).
5. Category FAQ (file rules for that category, delays).
6. Contact band.

Starter copy:

| Page | H1 | Line |
|---|---|---|
| `/packaging` | Packaging personnalisé à Sfax | Étuis, boîtes et coffrets imprimés et découpés à vos dimensions, avec prototype avant production. |
| `/grand-format` | Grand format, covering et habillage | Bâches, adhésifs, roll-up, véhicules et kiosques : des visuels qui se voient de loin. |
| `/etiquettes` | Étiquettes et stickers sur mesure | Ronds, carrés ou à la forme, en planches ou en rouleau, avec dorure si vous le souhaitez. |
| `/impression` | Impression offset et numérique | Cartes de visite, flyers, brochures et catalogues, du petit tirage à la grande série. |
