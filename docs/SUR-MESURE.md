# Sur mesure: 3D configurators and custom quotes

**Top business priority** after the first launch. Reference: the "sur mesure" configurator of
kobox.tn (packaging boxes + floor display, live 3D, technical dieline, quote request).
We build the same kind of tool for INK'OLORS, with our own models, look and copy.

Three parts:
1. **Box configurator**: parametric box models → dieline drawing (SVG/PDF) + 3D folding box with artwork on each face.
2. **Floor display configurator**: adjustable cardboard floor display in 3D, artwork per face.
3. **Custom quote requests**: every configuration (and any custom job that fits no model) ends as a quote request the shop handles in the back office.

Data: `seed/configurator.json` (models, sizes, ranges, settings). No prices in the seed: prices are entered in the back office; anything without a price shows "Sur devis".

---

## 1. Page `/sur-mesure`

Mockups: `docs/design/sur-mesure.png` (this page) and `docs/design/configurateur-boites.png` (§3).

1. Hero: "Solutions sur mesure", one line: Packaging, présentoirs et projets spéciaux, conçus à vos dimensions et produits dans notre atelier à Sfax. Buttons: **Lancer le configurateur** (scrolls to the chooser) · **Décrire un projet** (generic form).
2. How it works (4 steps, CMYK numbers): 1 Vos besoins · 2 Conception (modèle et plan de découpe) · 3 Prototype et validation (BAT) · 4 Production et livraison.
3. **Chooser** "Que souhaitez-vous créer ?": three cards with an illustration, a tag and a CTA: Boîtes & caisses (Emballage → `/sur-mesure/boites`), Présentoir de sol (PLV → `/sur-mesure/presentoir`), Un autre projet (Sur devis → generic form). Later: étuis, boîte bouteille, présentoir de comptoir.
4. "Votre projet ne rentre dans aucune case ?" → generic custom-job form (product `projet-sur-mesure` in `seed/products.json`).
5. Under the chooser, three selling points: Aperçu 3D en direct · Plan de découpe téléchargeable (SVG) · Prix indicatif ou devis rapide.
6. The generic form sits next to an aside: "Vous préférez en parler ?" (phones + WhatsApp) and "Ensuite" (numéro de demande par email → étude et rappel → devis puis prototype ou BAT).
7. Inspiration: portfolio items of categories packaging + plv.

Each configurator is its own route, loaded with `next/dynamic` (`ssr: false`) so Three.js never weighs on other pages.

## 2. Configurator layout (both configurators)

- **Desktop**: viewer on the left (~58 %), steps on the right. Top of the steps column: progress "1 / 7" + step dots + chips summarising the choices made so far + **unit price / total** (or "Sur devis").
- **Mobile**: viewer on top (45 % of the screen height, sticky), steps underneath as an accordion; price bar fixed at the bottom.
- Viewer toolbar: view tabs **3D** · **Plan de découpe** (boxes only); camera presets; fold slider **À plat → Fermée → Ouverte**; caption "Glissez pour tourner · molette pour zoomer" (mobile: "Glissez pour tourner · pincez pour zoomer").
- Every step can be reopened; changing a size keeps artwork placement in % of the face.
- State lives in one zustand store per configurator, serialised to the URL (`?c=` base64 JSON) so a configuration can be shared and reopened.

## 3. Box configurator `/sur-mesure/boites`

### Models (v1)
| id | Name (FR) | Standard | Use |
|---|---|---|---|
| `mailer-0427` | Boîte d'expédition à rabat | FEFCO 0427 | e-commerce, cadeaux, cosmétiques |
| `rsc-0201` | Caisse américaine | FEFCO 0201 | expédition, groupage |
| `etui-tuck` | Étui à rabats (bouteille, flacon) | Tuck-end folding carton | olive oil, cosmetics (see portfolio) |

v2 (only after v1 is validated with the shop): `bottle-handle` (boîte bouteille avec poignée, see portfolio), `tray-lid` (coffret couvercle + fond).

### Steps
1. **Dimensions**: catalogue of standard sizes per model (L × l × h mm), filter chips by activity (Bijoux & accessoires, Cosmétique, Parfums & bougies, Alimentaire, Huile d'olive, Vêtements, Colis e-commerce), search box, a "Conseillé pour …" hint per size, a "white board available" badge. **Custom size** inputs within the model's min/max (custom size → always "Sur devis"). Helper **"Trouver la boîte pour mon produit"**: user types product L × l × h + margin → suggests the smallest standard sizes that fit.
2. **Quantité**: stepper in packs (step per model, e.g. 50 or 10), shows pieces and total.
3. **Carton**: board colour (Brun kraft / Blanc) with per-piece price under each; board grade if the model allows (simple / double cannelure / carton compact).
4. **Zones d'impression**: checkboxes per face, grouped Extérieur (Dessus, Face avant, Arrière, Gauche, Droite, Dessous) and Intérieur (Intérieur couvercle). Ticking a face highlights it in 3D.
5. **Type d'impression**: Sérigraphie 1 couleur / 2 couleurs (priced per piece, ideal for a logo) · Numérique quadri (Sur devis) · Offset quadri, large runs (Sur devis). Disabled until at least one zone is ticked.
6. **Création**: for each ticked face: upload (PNG, JPG, SVG, PDF; PDF first page rendered with pdf.js), then position (drag on a 2D face preview), scale slider, rotation 0/90/180/270, "centrer", "remplir la face". Live on the 3D box. Option "Je n'ai pas de visuel : création graphique par votre équipe".
7. **Coordonnées**: Nom / Société *, Téléphone *, Email *, Ville, Message (placeholder: Qu'est-ce que vous vendez ? Vos délais ?). Summary: model, size, colour, zones, print type, quantity, unit price, total TTC + HT, or "Sur devis". Button **Envoyer ma demande de devis** + "Continuer sur WhatsApp".

Info panel under the summary (texts from back-office settings): délais moyens, livraison / retrait, paiement (e.g. acompte à la validation du BAT). **[À confirmer par l'atelier]**

### Parametric model = single source of truth
A model is a **tree of panels**. The same definition produces the flat dieline and the 3D box.

```ts
type Expr = string;                 // e.g. "L", "W + 2*t", "H*0.6", evaluated with { L, W, H, t, bleed }
type PanelDef = {
  id: string;                       // "bottom", "front", "lid", "tuck", "dust-left"…
  w: Expr; h: Expr;                 // size in the panel's local 2D frame (mm)
  shape?: "rect" | "tuck" | "dust" | "rounded" | { path: string };  // outline helpers for flaps
  parent?: string; edge?: "top" | "bottom" | "left" | "right";      // hinge on the parent's edge
  foldClosed: number;               // degrees around the hinge when the box is closed (e.g. 90, -90, 180)
  foldOpen?: number;                // angle in the "open" state (lid ≈ 110)
  face?: "top" | "front" | "back" | "left" | "right" | "bottom" | "inside-top"; // printable face it shows
  glue?: boolean;                   // glue flap
};
type BoxModel = { id: string; t: number; panels: PanelDef[]; limits: { L: [number, number]; W: [number, number]; H: [number, number] } };
```

Geometry code in `lib/box/` (pure TypeScript, no React, fully unit-tested):
- `layoutFlat(model, dims)` → 2D polygons per panel, laid out flat by walking the tree.
- `dieline(model, dims)` → `{ cut: Path[], crease: Path[], bleed: Path[], faces: Record<face, Rect>, flatSize: { w, h } }`. Cut = outer contour, crease = shared edges between panels.
- `toSVG(dieline, opts)` → SVG with layers: cut (solid, red in technical view), crease (dashed), printed faces (light fill), dimension arrows (L, l, h), title block (model, dims, flat size, date, "Schéma indicatif : le tracé de production est validé par INK'OLORS"). `toPDF` via the same paths (pdfkit) for the back office.
- Tests: flat size matches hand-computed values for 3 sizes per model; every crease is shared by exactly two panels; SVG snapshot tests.

### 3D viewer (React Three Fiber + drei)
- Each panel = a `<group>` placed at its hinge with a thin box mesh (thickness `t`, mm → scene units /1000) as child. Rotation = `lerp(0, foldClosed, fold)`; fold slider: 0 = flat, 1 = closed, 1→2 opens the lid to `foldOpen`.
- Materials: outside / inside different (kraft or white), subtle procedural paper noise; printed face = `CanvasTexture` composed from board colour + artwork (placed by % x/y, scale, rotation). Re-compose only the changed face.
- Camera presets with drei `CameraControls.setLookAt(…, true)`: Vue 3/4, Dessus, Face avant, Arrière, Gauche, Droite, Intérieur, plus a preset that opens the box.
- Lighting: `Environment` preset "studio" + `ContactShadows`. `dpr={[1, 2]}`, textures ≤ 2048 px, `frameloop="demand"`.
- `snapshot()` → PNG of the current view (`preserveDrawingBuffer`), attached to the quote.
- Plan de découpe tab: the SVG from `toSVG()` with the artwork drawn on the printed faces, zoom/pan, **Télécharger (SVG)**.

### Price (optional, like Kobox)
Back office per model × size: price per piece **brun** and **blanc**. Settings per model: pack step, default quantity, recommended quantity. Print add-ons: sérigraphie price per piece per colour, higher price below a small-run threshold, one-time plate (cliché) fee or free above a quantity. Total = (board price + print add-on) × quantity (+ plate fee). Shown TTC and HT. **Any missing price, custom size, digital/offset print → "Sur devis".** Always recomputed on the server.

## 4. Floor display configurator `/sur-mesure/presentoir`

Parametric cardboard floor display (like the Sunflower/Jufré jobs in the portfolio, but floor-standing).

### Steps
1. **Dimensions** (sliders + number inputs, cm): hauteur totale, largeur, profondeur (ranges from `seed/configurator.json`, to confirm with the shop); **fronton** (header): forme Arrondi / Droit, hauteur; **haut des côtés**: Droit / Arrondi / Descendant vers l'avant; **bandeau bas** height.
2. **Étages**: number of shelves (auto-spread or manual spacing), front lip height (default 5 cm), shelf inclination (flat / tilted).
3. **Socle**: none / base reinforced / base with kick plate.
4. **Charge**: expected weight per shelf → shows the recommended board (simple / double cannelure) as advice.
5. **Couleur**: brun / blanc / impression quadri totale.
6. **Visuels**: one upload per face: fronton, côté gauche, côté droit, bandeau bas, rebords d'étages (PDF, AI, PNG, JPG; PDF/AI rendered with pdf.js; AI files only if PDF-compatible). Live on the 3D model. Download a PDF template of each face (dimensions + bleed).
7. **Quantité**.
8. **Coordonnées**: as boxes + Ville, Adresse de livraison.

Price: "Sur devis" (no grid in v1).

### Geometry
`lib/display/`: builds panels from the parameters (back, 2 sides with chosen top profile, fronton with arc, shelves with lips, bottom band, base). Same pattern as boxes: pure functions + R3F renderer. Slider "À plat ↔ Monté" (explode/assemble animation). Presets: Vue 3/4, Face, Gauche, Droite, Arrière, Dessus. No production dieline in v1 (the shop draws it); export a dimensioned front/side drawing (SVG) for the quote.

## 5. Custom quote requests (all sur-mesure flows)

Sources: box configurator, floor display configurator, generic form `projet-sur-mesure`, 2D products with `forcesQuote`.

Stored in `quote_requests`:
- `reference` (`IO-2026-0001`), `source` (box | display | custom | product), `modelId` + `modelVersion`, `config` (jsonb), indicative price (if any), `snapshotUrl` (PNG), `dielineUrl` (SVG, generated server-side from `config`, never trusted from the browser), artwork files, contact, message, status, internal notes, price lines, quote PDF url.
- Status: Nouveau → En étude → Devis envoyé → Accepté → Prototype / BAT → En production → Livré · or Refusé / Sans suite.

On submit:
- Customer: confirmation screen with the reference + email summary (snapshot, choices, next steps) + "Continuer sur WhatsApp" (prefilled: reference + model + size + quantity).
- Shop: email with a link to the request in the back office.
- Rate limit + honeypot on the public form; files go to private storage.

In the back office (see `docs/BACK-OFFICE.md`): read-only 3D viewer of the exact configuration, download dieline SVG/PDF, snapshot and artwork, add price lines, generate and email a PDF quote, change status.

## 6. Done when (Phase 2 acceptance)
- 3 box models: dieline SVG flat sizes verified by the shop on a real cut, 3D folds without gaps at 1440 and 390 px, artwork on any face.
- Floor display: every slider updates the 3D in under 100 ms on a mid-range phone.
- A quote request from each configurator reaches the back office with snapshot, dieline and files, and the shop can send a PDF quote from it.
