# Back office (simple)

A small admin inside the same Next.js app, under `/admin`. No external CMS, no page builder.
Built with shadcn/ui tables, forms and sheets. Must work on a phone: the shop owner will often
check requests from the workshop.

Principles: few screens, plain French labels, every list filterable and searchable, every action
logged, nothing deleted for real (archive instead).

## Users and access
- Roles: **admin** (everything) and **staff** (requests, orders, portfolio; no settings, no prices, no users).
- Login: Better Auth magic link. Invite a staff member by email from **Utilisateurs**.

## Screens

### Tableau de bord `/admin`
Counters: new quote requests, requests waiting for the customer, BAT waiting, orders in production (Phase 3).
Latest 10 requests. Quick links. Nothing else.

### Demandes de devis `/admin/devis`
- List: reference, date, customer, source (Produit / Boîte 3D / Présentoir 3D / Projet sur mesure / Contact), product or model, quantity, indicative price, status, assigned to. Filters: status, source, date. Search: reference, name, phone.
- Detail:
  - Customer block (name, company, phone with **Appeler** and **WhatsApp** buttons, email, city).
  - Configuration summary in plain words (from `config`), indicative price if any.
  - For 3D sources: **read-only 3D viewer** of the exact configuration (same component as the site), snapshot, **Télécharger le plan de découpe (SVG / PDF)**.
  - Files: artwork and photos, with download and the automatic file-check badges.
  - **Price lines** (designation, quantity, unit price HT) → totals HT / TVA / TTC in DT (millimes internally).
  - **Générer le devis PDF** (INK'OLORS header, reference, lines, validity, conditions, delays, payment terms from settings) → **Envoyer par email** (customer gets the PDF + "Accepter le devis" link) or copy a WhatsApp message.
  - Status (Nouveau, En étude, Devis envoyé, Accepté, Prototype / BAT, En production, Livré, Refusé, Sans suite), assignee, **internal notes** (not visible to the customer), history timeline.

### Commandes `/admin/commandes` (Phase 3)
Kanban + list: Nouvelle → Fichier à vérifier → BAT envoyé → BAT validé → En production → Prête / Expédiée → Livrée. Upload the BAT, download print files, print the order sheet (fiche de fabrication), payment status (payée, acompte, à encaisser). Status change emails the customer.
As built so far (P3.3), for staff too: the list of orders, and each order read only: customer
(company, matricule fiscal), pickup or delivery, payment method and status, the lines with their
options as ordered, print files and the payment proof to download, totals and deposit, timeline.
The board, statuses, BAT and payment follow-up are P3.5. Paramètres → "Commandes et paiement":
deposit percentage, bank details for a transfer, D17 details.
P3.4: "Envoyer un BAT" on the order (file + note): each send is a new version (`order_proofs`),
sets the order to "BAT envoyé" and emails the customer their order's link. The customer
approves it (→ "BAT validé") or asks for a correction with a comment (→ "Fichier à vérifier"),
shown on the BAT card and in the timeline. Files the customer replaced stay, marked "remplacé";
lines ordered again say whose files to reuse.
P3.5: the board (one column per stage, "Prête / Expédiée" together, the latest 15 delivered;
cancelled and archived orders in the list only) and the list with search and filters. Orders
move from their page, card "Suivi" (no drag and drop: it works on the workshop's phone): status,
payment status (en attente, preuve reçue, acompte payé, payé), internal notes, archive. "BAT
envoyé" comes only from sending a BAT. "Prévenir le client" emails the customer, in their
language and with their order's link, for En production, Prête (pick up, or the shop calls about
the delivery), Expédiée, Livrée and Annulée. "Fiche de fabrication" prints what to make (options,
current files, approved BAT, notes, a checklist), without prices. The dashboard counts orders to
handle, BATs with the customer, in the workshop and ready.

### Catalogue
- **Produits** `/admin/produits`: list from `products`; enable/disable; edit names, summary, options through a form generated from the schema (advanced: JSON editor with validation and live form preview). Saving creates a new schema version.
- **Prix** `/admin/prix` (Phase 3 for 2D products): grid editor per product (rows = option combinations, columns = quantity tiers), CSV export/import so prices can be filled in Excel.
  As built (P3.2, `lib/admin/price-layout.ts`, `price-csv.ts`, `price-actions.ts`):
  - The table comes from the product itself: grid keys and their options (a field hidden by
    `showIf` gives an empty value, a toggle `oui`/`non`, a size its preset, the stickers' size
    band), the quantity tiers, the add-ons with their unit, express. Area products: a price per m²
    per material.
  - Every combination is listed when there are at most 1000 and no number among the keys;
    otherwise (brochures: page count) the shop adds the rows it prices. Filters per key, 100 rows
    at a time, the combination kept in view while the tiers scroll.
  - CSV (grid or materials only): `;` and decimal commas, UTF-8 with BOM, as a French-language
    Excel opens and saves it; reading also takes `,` or tabs. The import fills the editor (cells
    in yellow) and nothing is saved before "Enregistrer les prix". Lines missing from the file
    change nothing, an empty cell removes a price; a file with any wrong line is refused whole.
  - Saving sends the whole table; the server checks every row against the product, replaces the
    table in one transaction, logs the counts in the Journal and refreshes the "prices" cache.
    Rows that no longer fit the product (an option removed) are flagged and dropped on save.
- **Configurateur** `/admin/configurateur` (Phase 2):
  - Models: enable/disable each box model and the floor display.
  - Sizes per model: add/edit/archive (L, l, h, activities, hint, white available) + **price per piece brun / blanc**.
  - Settings: pack step, default and recommended quantity, sérigraphie price per colour, small-run threshold and price, plate fee / free-from quantity, display ranges (min/max of each slider), info texts (délais, livraison, paiement), show prices on/off.

### Réalisations `/admin/realisations`
Upload photos (resized with sharp), category, title, caption, alt text, client name, **client approved** toggle (only approved items are public), featured on home, order by drag-and-drop.

### Clients `/admin/clients`
Built automatically from requests and orders (deduplicated by phone/email): contact details, history of requests and orders, notes. Export CSV.

### Paramètres `/admin/parametres` (admin only)
Shop details (phones, WhatsApp number, address, hours, email, social links), VAT rate, default delays, delivery and payment texts, notification recipients (who gets the "new request" email), quote PDF footer (matricule fiscal, RIB text **[à fournir par l'atelier]**, conditions).

### Utilisateurs `/admin/utilisateurs` (admin only)
Invite, change role, deactivate.

### Journal
Simple audit log table (who, what, when) shown on each request/order timeline and as a global list.

## Notifications
- New quote request or order → email to the notification recipients (+ the request link).
- Optional: daily summary email at 8:00 of open requests.
- No SMS/WhatsApp API in v1: buttons open WhatsApp with a prefilled message.

## Out of scope for the simple back office
Accounting, stock management, invoicing beyond the PDF quote, multi-shop, complex permissions.
