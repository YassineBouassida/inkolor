import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { and, eq, inArray, like, or } from "drizzle-orm";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { db } from "../db/index.ts";
import { readSeed } from "../db/seed-data.ts";
import {
  auditLog,
  orderItems,
  orderProofs,
  orders,
  products,
  quoteRequests,
  uploads,
} from "../db/schema.ts";
import { catalogSchema, productSchema } from "../lib/forms/definition.ts";
import { defaultValues } from "../lib/forms/engine.ts";
import { signedQuery } from "../lib/storage/signing.ts";
import { deleteFile, writeBytes } from "../lib/storage/local.ts";
import { createUsers, loginAs, removeUsers, testUser } from "./login.ts";

// The back office's how-to video and the guide's screenshots, for the shop team (French).
// Not a test: it only runs with GUIDE=1, against the e2e build (E2E=1 pnpm build):
//   GUIDE=1 PORT=3001 CI=1 pnpm exec playwright test e2e/guide.spec.ts
// It writes three videos (.screens/guide/guide-1-devis.webm, -2-prix-commandes, -3-suivi), each
// under 15 MB, the screenshots, and the voiceover: its script with timecodes (voix-off.md) and
// one .srt per video.
// The demo customers, orders and request are made here and deleted at the end with their files
// and journal lines; prices and settings are shown, never saved.

test.skip(!process.env.GUIDE, "Records the how-to video: set GUIDE=1.");

const out = ".screens/guide";
const size = { width: 1280, height: 720 };
const admin = testUser("admin", "Équipe INK'OLORS");
const quoteReference = "IO-2026-0801";
const created = { orders: [] as number[], quote: 0, files: [] as string[] };

// ---- Demo data -----------------------------------------------------------------------------

async function demoPdf(title: string, subtitle: string, size: [number, number]) {
  const document = await PDFDocument.create();
  const page = document.addPage(size);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const font = await document.embedFont(StandardFonts.Helvetica);
  page.drawRectangle({ x: 0, y: 0, width: size[0], height: size[1], color: rgb(0.42, 0.09, 0.47) });
  page.drawText(title, { x: 30, y: size[1] - 80, size: 28, font: bold, color: rgb(1, 1, 1) });
  page.drawText(subtitle, { x: 30, y: size[1] - 110, size: 14, font, color: rgb(1, 0.85, 0.95) });
  return Buffer.from(await document.save());
}

async function storeFile(name: string, bytes: Buffer, orderId: number) {
  const id = crypto.randomUUID();
  const storageKey = `uploads/guide/${id}.pdf`;
  await writeBytes(storageKey, bytes);
  await db.insert(uploads).values({
    id,
    storageKey,
    originalName: name,
    mimeType: "application/pdf",
    sizeBytes: bytes.length,
    purpose: "artwork",
    status: "uploaded",
    orderId,
  });
  created.files.push(id);
}

const lines = (rows: [string, string][]) => rows.map(([label, value]) => ({ label, value }));

test.beforeAll(async () => {
  await mkdir(out, { recursive: true });
  await createUsers(admin);
  const seed = readSeed<{ optionSets: unknown; commonFields: unknown; products: unknown[] }>(
    "products.json",
  );
  const catalog = catalogSchema.parse(seed);
  const cards = productSchema.parse(
    seed.products.find((raw) => (raw as { slug: string }).slug === "cartes-de-visite"),
  );
  const [cardsRow] = await db
    .select({ id: products.id, version: products.version })
    .from(products)
    .where(eq(products.slug, "cartes-de-visite"));

  const [{ id: quoteId }] = await db
    .insert(quoteRequests)
    .values({
      reference: quoteReference,
      source: "product",
      productId: cardsRow.id,
      modelVersion: cardsRow.version,
      config: { product: "cartes-de-visite", values: defaultValues(cards, catalog) },
      quantity: 500,
      name: "Salma Trabelsi",
      company: "Miel de Sfax",
      phone: "+21698123456",
      email: "salma.trabelsi@example.com",
      message: "Pour le salon de l'artisanat, avec notre nouveau logo.",
      locale: "fr",
    })
    .$returningId();
  created.quote = quoteId;

  const demo = [
    {
      reference: "CMD-2026-0801",
      status: "new",
      name: "Karim Ben Salah",
      company: "Café Zitouna",
      fulfilment: "delivery",
      paymentMethod: "transfer",
      paymentStatus: "proof_received",
      designation: "Flyers",
      quantity: 1000,
      summary: [
        ["Format", "A5 · 148 × 210 mm"],
        ["Papier", "Couché 170 g"],
        ["Impression", "Recto-verso"],
      ],
      ht: 180_000,
    },
    {
      reference: "CMD-2026-0802",
      status: "file_check",
      name: "Amira Gharbi",
      company: "Pharmacie Ennour",
      fulfilment: "pickup",
      paymentMethod: "cash",
      paymentStatus: "pending",
      designation: "Cartes de visite",
      quantity: 500,
      summary: [
        ["Format", "Standard 85 × 55 mm"],
        ["Papier", "Couché mat 350 g"],
      ],
      ht: 45_000,
    },
    {
      reference: "CMD-2026-0803",
      status: "proof_sent",
      name: "Sami Ben Ali",
      company: "Garage Ben Ali",
      fulfilment: "pickup",
      paymentMethod: "d17",
      paymentStatus: "pending",
      designation: "Stickers & étiquettes",
      quantity: 250,
      summary: [
        ["Forme", "Rond"],
        ["Matière", "Vinyle blanc"],
      ],
      ht: 60_000,
    },
    {
      reference: "CMD-2026-0804",
      status: "production",
      name: "Leila Mansour",
      company: "École Elfarabi",
      fulfilment: "pickup",
      paymentMethod: "transfer",
      paymentStatus: "deposit_paid",
      designation: "Roll-up",
      quantity: 2,
      summary: [
        ["Format", "85 × 200 cm"],
        ["Structure", "Standard"],
      ],
      ht: 300_000,
    },
    {
      reference: "CMD-2026-0805",
      status: "ready",
      name: "Hédi Jaziri",
      company: "Hôtel Ennakhil",
      fulfilment: "delivery",
      paymentMethod: "transfer",
      paymentStatus: "paid",
      designation: "Bâches & banderoles",
      quantity: 1,
      summary: [
        ["Dimensions", "300 × 100 cm"],
        ["Matière", "Bâche PVC 510 g"],
      ],
      ht: 95_000,
    },
  ] as const;
  for (const [index, order] of demo.entries()) {
    const vat = Math.round(order.ht * 0.19);
    const [{ id }] = await db
      .insert(orders)
      .values({
        reference: order.reference,
        status: order.status,
        name: order.name,
        company: order.company,
        phone: `+2162250${String(index).padStart(4, "0")}`,
        email: `guide-${index}@example.com`,
        fulfilment: order.fulfilment,
        city: order.fulfilment === "delivery" ? "Sfax" : null,
        address: order.fulfilment === "delivery" ? "Avenue Habib Bourguiba, n° 12" : null,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        totalHtMillimes: order.ht,
        vatMillimes: vat,
        totalTtcMillimes: order.ht + vat,
        vatBasisPoints: 1900,
        message: index === 0 ? "Pour l'ouverture de la nouvelle salle, vendredi." : null,
        locale: "fr",
      })
      .$returningId();
    created.orders.push(id);
    await db.insert(orderItems).values({
      orderId: id,
      config: { product: "demo" },
      designation: order.designation,
      summary: { fr: lines(order.summary as unknown as [string, string][]), ar: [] },
      quantity: order.quantity,
      totalHtMillimes: order.ht,
    });
  }
  await storeFile(
    "flyers-cafe-zitouna-A5.pdf",
    await demoPdf("Café Zitouna", "Flyer A5 · ouverture", [420, 595]),
    created.orders[0],
  );
});

test.afterAll(async () => {
  const orderIds = created.orders;
  if (orderIds.length > 0) {
    await db.delete(orderProofs).where(inArray(orderProofs.orderId, orderIds));
  }
  // Every file of the demo: the print file, the BAT, the quote's PDF.
  const files = await db
    .select({ id: uploads.id, storageKey: uploads.storageKey })
    .from(uploads)
    .where(
      or(
        orderIds.length > 0 ? inArray(uploads.orderId, orderIds) : undefined,
        created.quote ? eq(uploads.quoteRequestId, created.quote) : undefined,
        like(uploads.originalName, "bat-%-guide.pdf"),
      ),
    );
  for (const file of files) {
    await deleteFile(file.storageKey);
    await db.delete(uploads).where(eq(uploads.id, file.id));
  }
  await db
    .delete(auditLog)
    .where(
      or(
        orderIds.length > 0
          ? and(eq(auditLog.entityType, "order"), inArray(auditLog.entityId, orderIds.map(String)))
          : undefined,
        and(eq(auditLog.entityType, "quote"), eq(auditLog.entityId, String(created.quote))),
        eq(auditLog.userId, admin.id),
      ),
    );
  if (orderIds.length > 0) await db.delete(orders).where(inArray(orders.id, orderIds));
  if (created.quote) await db.delete(quoteRequests).where(eq(quoteRequests.id, created.quote));
  await removeUsers(admin);
});

// ---- Captions and a visible cursor, kept across page loads ---------------------------------

function overlay() {
  const install = () => {
    if (document.getElementById("guide-caption")) return;
    const style = document.createElement("style");
    style.textContent = `
      #guide-caption { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%);
        z-index: 2147483647; width: max-content; max-width: min(880px, 90vw);
        background: rgba(43, 10, 50, 0.94); color: #fff; padding: 14px 22px 15px;
        border-radius: 14px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28); text-align: center;
        font: 600 20px/1.4 Inter, "Segoe UI", system-ui, sans-serif; }
      #guide-caption small { display: block; margin-bottom: 4px; color: #f6c3ef;
        font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
      #guide-cursor { position: fixed; z-index: 2147483647; width: 24px; height: 24px;
        margin: -12px 0 0 -12px; border-radius: 50%; pointer-events: none;
        background: rgba(232, 0, 140, 0.28); border: 2px solid #e8008c;
        transition: transform 0.12s; }
      #guide-cursor.down { transform: scale(0.65); }
      html.guide-shot #guide-caption, html.guide-shot #guide-cursor,
      #guide-caption:empty { display: none; }`;
    document.head.append(style);
    const caption = document.createElement("div");
    caption.id = "guide-caption";
    caption.setAttribute("aria-hidden", "true");
    const cursor = document.createElement("div");
    cursor.id = "guide-cursor";
    document.body.append(caption, cursor);
    const saved = JSON.parse(sessionStorage.getItem("guide") ?? "{}");
    caption.innerHTML = saved.html ?? "";
    cursor.style.left = `${saved.x ?? -40}px`;
    cursor.style.top = `${saved.y ?? -40}px`;
    addEventListener(
      "mousemove",
      (event) => {
        cursor.style.left = `${event.clientX}px`;
        cursor.style.top = `${event.clientY}px`;
        const state = JSON.parse(sessionStorage.getItem("guide") ?? "{}");
        sessionStorage.setItem(
          "guide",
          JSON.stringify({ ...state, x: event.clientX, y: event.clientY }),
        );
      },
      true,
    );
    addEventListener("mousedown", () => cursor.classList.add("down"), true);
    addEventListener("mouseup", () => cursor.classList.remove("down"), true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", install);
  else install();
}

const escape = (text: string) =>
  text.replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]!);

// The voiceover: each caption has its spoken line. The recording waits long enough for it at a
// calm French pace (about 13 characters a second), and notes when each line starts, for the
// script and the subtitles written at the end (.screens/guide/voix-off.md, guide-*.srt).
type Cue = { start: number; end: number; chapter: string; caption: string; voice: string };
const cues: Record<string, Cue[]> = {};
const partEnds: Record<string, number> = {};
let currentPart = "";
let partStart = 0;
const speakingMs = (voice: string) => Math.round((voice.length / 13) * 1000) + 400;

/** A caption on screen, with its spoken line, left long enough to read it and say it. */
async function say(page: Page, chapter: string, text: string, voice: string, extra = 0) {
  const html = `<small>${escape(chapter)}</small>${escape(text)}`;
  await page.evaluate((value) => {
    const state = JSON.parse(sessionStorage.getItem("guide") ?? "{}");
    sessionStorage.setItem("guide", JSON.stringify({ ...state, html: value }));
    const caption = document.getElementById("guide-caption");
    if (caption) caption.innerHTML = value;
  }, html);
  const start = Date.now() - partStart;
  const wait = Math.max(2600, text.length * 58, speakingMs(voice)) + extra;
  (cues[currentPart] ??= []).push({ start, end: start + wait, chapter, caption: text, voice });
  await page.waitForTimeout(wait);
}

const titles: Record<string, string> = {
  "1-devis": "Connexion et demandes de devis",
  "2-prix-commandes": "Prix et commandes",
  "3-suivi": "BAT validé, suivi et fabrication",
};

function clock(ms: number, separator = ".") {
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${minutes}:${String(seconds).padStart(2, "0")}${separator}${tenths}`;
}

function srtTime(ms: number) {
  const total = Math.max(0, Math.round(ms));
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `${pad(Math.floor(total / 3_600_000))}:${pad(Math.floor(total / 60_000) % 60)}:${pad(
    Math.floor(total / 1000) % 60,
  )},${pad(total % 1000, 3)}`;
}

/** One .srt per video (the spoken lines), and the whole script in Markdown. */
async function writeVoiceover() {
  const sections: string[] = [];
  for (const [part, list] of Object.entries(cues)) {
    const srt = list
      .map((cue, index) => {
        const next = list[index + 1]?.start ?? partEnds[part];
        return `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(Math.min(cue.end, next) - 100)}\n${cue.voice}\n`;
      })
      .join("\n");
    await writeFile(`${out}/guide-${part}.srt`, srt);
    const rows = list.map((cue, index) => {
      const next = list[index + 1]?.start ?? partEnds[part];
      const room = (next - cue.start) / 1000;
      return `| ${clock(cue.start)} | ${room.toFixed(1).replace(".", ",")} s | ${cue.voice} |`;
    });
    sections.push(
      [
        `## Vidéo ${part.slice(0, 1)} · ${titles[part]}`,
        "",
        `Fichier : \`guide-${part}.webm\` · durée ${clock(partEnds[part])} · sous-titres : \`guide-${part}.srt\``,
        "",
        "| Début | Place | Texte à dire |",
        "|---|---|---|",
        ...rows,
      ].join("\n"),
    );
  }
  const script = [
    "# Voix off du guide du back office",
    "",
    "Trois vidéos, en français. Chaque ligne commence à son **début** (minutes:secondes) et doit",
    "finir avant la suivante : **Place** est le temps disponible. Rythme calme, environ 13 caractères",
    "par seconde ; chaque ligne a été calculée pour tenir à ce rythme.",
    "",
    "Prononciation : BAT « bé-a-té », HT « hache-té », TTC « té-té-cé », TVA « té-vé-a »,",
    "CSV « cé-esse-vé », D17 « dé dix-sept », PDF « pé-dé-èffe ». Ink'olors : [prononciation à",
    "confirmer avec l'atelier].",
    "",
    "Les fichiers .srt ont les mêmes lignes et les mêmes temps : un outil de voix ou de montage",
    "peut les lire directement.",
    "",
    ...sections.flatMap((section) => [section, ""]),
  ].join("\n");
  await writeFile(`${out}/voix-off.md`, script);
}

async function point(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 22 });
  await page.waitForTimeout(350);
}

async function tap(page: Page, target: Locator) {
  await point(page, target);
  await target.click();
  await page.waitForTimeout(500);
}

async function type(page: Page, target: Locator, text: string) {
  await tap(page, target);
  await target.fill("");
  await target.pressSequentially(text, { delay: 45 });
  await page.waitForTimeout(300);
}

let shot = 0;
/** A screenshot for the guide, without the caption and the cursor. */
async function capture(page: Page, name: string) {
  await page.evaluate(() => document.documentElement.classList.add("guide-shot"));
  shot++;
  await page.screenshot({ path: `${out}/${String(shot).padStart(2, "0")}-${name}.png` });
  await page.evaluate(() => document.documentElement.classList.remove("guide-shot"));
}

async function scrollTo(page: Page, target: Locator) {
  await target.evaluate((element) =>
    element.scrollIntoView({ behavior: "smooth", block: "start" }),
  );
  await page.waitForTimeout(900);
}

// ---- The video -----------------------------------------------------------------------------

test("record the back office's how-to", async ({ browser }) => {
  test.setTimeout(20 * 60 * 1000);
  // Three videos, one per part (each small enough to share), the session kept between them.
  let session: Awaited<ReturnType<BrowserContext["storageState"]>> | undefined;
  let context!: BrowserContext;
  let page!: Page;
  let part = "";
  async function startPart(name: string, path?: string) {
    part = name;
    context = await browser.newContext({
      viewport: size,
      recordVideo: { dir: `${out}/raw`, size },
      storageState: session,
    });
    await context.addInitScript(overlay);
    // The video starts with the page: the cues count from here.
    currentPart = name;
    partStart = Date.now();
    page = await context.newPage();
    if (path) await page.goto(path);
  }
  async function endPart() {
    partEnds[part] = Date.now() - partStart;
    session = await context.storageState();
    const video = page.video();
    await context.close();
    if (video) await copyFile(await video.path(), `${out}/guide-${part}.webm`);
  }

  await startPart("1-devis");

  // 1. Logging in.
  const login = "1 · Se connecter";
  await page.goto("/connexion?next=%2Fadmin");
  await say(
    page,
    login,
    "Le back office se trouve à l'adresse du site suivie de /admin.",
    "Bienvenue dans le back office d'Ink'olors. Pour l'ouvrir, tapez l'adresse du site suivie de slash admin.",
  );
  await type(page, page.getByLabel("Adresse email"), admin.email);
  await say(
    page,
    login,
    "Pas de mot de passe : entrez votre adresse e-mail…",
    "Il n'y a pas de mot de passe. Entrez simplement votre adresse e-mail, puis demandez le lien.",
  );
  await tap(page, page.getByRole("button", { name: "Recevoir le lien" }));
  await expect(page.getByText("Vérifiez votre boîte mail")).toBeVisible();
  await capture(page, "connexion");
  await say(
    page,
    login,
    "… puis cliquez sur le lien reçu par e-mail. Il est valable 5 minutes.",
    "Vous recevez un e-mail avec un lien de connexion. Cliquez dessus dans les cinq minutes : il ne sert qu'une fois.",
  );
  await loginAs(page, admin, "/admin");

  // 2. The dashboard.
  const dashboard = "2 · Tableau de bord";
  await say(
    page,
    dashboard,
    "Le tableau de bord résume ce qui attend l'atelier.",
    "Vous arrivez sur le tableau de bord. Il résume en un coup d'œil ce qui attend l'atelier.",
  );
  await point(page, page.getByRole("link", { name: /^À traiter/ }));
  await say(
    page,
    dashboard,
    "En haut, les commandes : à traiter, BAT chez le client, à l'atelier, prêtes.",
    "En haut, les commandes : celles à traiter, les BAT envoyés au client, le travail en cours à l'atelier, et les commandes prêtes à remettre.",
  );
  await point(page, page.getByRole("link", { name: /^Nouvelles demandes/ }));
  await say(
    page,
    dashboard,
    "Dessous, les demandes de devis. Chaque compteur ouvre la liste.",
    "Juste en dessous, les demandes de devis. Un clic sur un compteur ouvre la liste correspondante.",
  );
  await capture(page, "tableau-de-bord");

  // 3. A quote request.
  const quotes = "3 · Demandes de devis";
  await tap(
    page,
    page
      .getByRole("navigation", { name: "Back office" })
      .getByRole("link", { name: "Demandes de devis" }),
  );
  await say(
    page,
    quotes,
    "Toutes les demandes du site arrivent ici : formulaires produit, sur mesure, contact.",
    "Toutes les demandes du site arrivent ici : celles des formulaires produit, des projets sur mesure et du formulaire de contact.",
  );
  await capture(page, "demandes");
  await tap(page, page.getByRole("link", { name: quoteReference }).first());
  await expect(page.getByRole("heading", { level: 1, name: quoteReference })).toBeVisible();
  await say(
    page,
    quotes,
    "La demande : le client, ses choix en clair, ses fichiers, son message.",
    "En ouvrant une demande, vous voyez le client, ses choix écrits en clair, ses fichiers et son message.",
  );
  await point(page, page.getByRole("link", { name: "WhatsApp" }).first());
  await say(
    page,
    quotes,
    "Appelez ou écrivez au client sur WhatsApp en un clic.",
    "Vous pouvez l'appeler, ou lui écrire sur WhatsApp, en un seul clic.",
  );
  await capture(page, "demande");
  const quoteLines = page.getByRole("region", { name: "Lignes du devis" });
  await scrollTo(page, quoteLines);
  await say(
    page,
    quotes,
    "Pour répondre avec un prix, ajoutez les lignes du devis.",
    "Pour lui répondre avec un prix, descendez jusqu'aux lignes du devis, et ajoutez une ligne par élément : la désignation, la quantité et le prix unitaire hors taxes.",
  );
  await tap(page, quoteLines.getByRole("button", { name: "Ajouter une ligne" }));
  await type(
    page,
    quoteLines.getByLabel("Désignation").last(),
    "Cartes de visite 85 × 55, couché mat 350 g",
  );
  await type(page, quoteLines.getByLabel("Qté").last(), "500");
  await type(page, quoteLines.getByLabel("Prix unitaire HT (DT)").last(), "0,090");
  await tap(page, quoteLines.getByRole("button", { name: "Ajouter une ligne" }));
  await type(page, quoteLines.getByLabel("Désignation").last(), "Livraison à Sfax");
  await type(page, quoteLines.getByLabel("Qté").last(), "1");
  await type(page, quoteLines.getByLabel("Prix unitaire HT (DT)").last(), "7");
  await say(
    page,
    quotes,
    "Les totaux HT, TVA et TTC se calculent tout seuls.",
    "Le total hors taxes, la TVA et le total TTC se calculent tout seuls. Pensez à enregistrer.",
  );
  await tap(page, quoteLines.getByRole("button", { name: "Enregistrer" }));
  await expect(quoteLines.getByText("Enregistré.")).toBeVisible();
  await capture(page, "lignes-devis");
  const send = page.getByRole("region", { name: "Devis", exact: true });
  await scrollTo(page, send);
  await tap(page, send.getByRole("button", { name: "Générer le devis PDF" }));
  await expect(send.getByText("Devis PDF généré.")).toBeVisible({ timeout: 15_000 });
  await say(
    page,
    quotes,
    "Générez le devis PDF, puis envoyez-le par e-mail ou par WhatsApp.",
    "Générez ensuite le devis en PDF. Vous pouvez l'envoyer par e-mail, ou par WhatsApp.",
  );
  await tap(page, send.getByRole("button", { name: "Envoyer par email" }));
  await expect(send.getByText("Devis envoyé par email.")).toBeVisible({ timeout: 15_000 });
  await say(
    page,
    quotes,
    "Le client reçoit le PDF et un lien pour accepter le devis en ligne.",
    "Le client reçoit le PDF, avec un lien pour accepter le devis en ligne pendant quatre-vingt-dix jours.",
  );
  await capture(page, "envoi-devis");
  const follow = page.getByRole("region", { name: "Suivi" });
  await scrollTo(page, follow);
  await say(
    page,
    quotes,
    "Le suivi : statut, qui s'en occupe, notes internes jamais montrées au client.",
    "Sur la droite, le suivi : le statut de la demande, la personne qui s'en occupe, et des notes internes que le client ne voit jamais.",
  );

  await endPart();

  // 4. Prices.
  await startPart("2-prix-commandes", "/admin");
  const prices = "4 · Prix";
  await tap(
    page,
    page.getByRole("navigation", { name: "Back office" }).getByRole("link", { name: "Prix" }),
  );
  await say(
    page,
    prices,
    "Un produit sans prix affiche « Sur devis » sur le site. Rien n'est jamais deviné.",
    "Passons aux prix. Un produit sans prix affiche « Sur devis » sur le site, et le client envoie une demande. Le site ne devine jamais un prix.",
  );
  await capture(page, "prix");
  await tap(page, page.getByRole("link", { name: "Roll-up", exact: true }));
  await say(
    page,
    prices,
    "Chaque case est le prix total HT pour cette quantité.",
    "Chaque produit a sa grille. Chaque case est le prix total hors taxes pour la quantité de sa colonne, et non un prix à l'unité.",
  );
  const cell = page.getByLabel("Prix HT, 1 ex. : 85 × 200 cm · Standard", { exact: true });
  await type(page, cell, "150");
  await say(
    page,
    prices,
    "Une case modifiée passe en jaune. « Enregistrer les prix » met le site à jour.",
    "Une case modifiée passe en jaune. Le bouton « Enregistrer les prix » met le site à jour tout de suite.",
  );
  await capture(page, "grille-prix");
  await point(page, page.getByRole("button", { name: "Exporter (CSV)" }));
  await say(
    page,
    prices,
    "Pour remplir beaucoup de prix : exportez en CSV, complétez dans Excel, importez.",
    "Pour saisir beaucoup de prix, exportez la grille en CSV, complétez-la dans Excel, puis importez-la ici.",
  );
  // A demonstration only: nothing is saved.
  await tap(page, page.getByRole("button", { name: "Annuler les modifications" }));
  await say(
    page,
    prices,
    "Ici, on annule : la démonstration ne change aucun prix.",
    "Ici, c'est une démonstration : on annule, et aucun prix n'est changé.",
  );

  // 5. Orders.
  const ordersChapter = "5 · Commandes";
  await tap(
    page,
    page.getByRole("navigation", { name: "Back office" }).getByRole("link", { name: "Commandes" }),
  );
  await say(
    page,
    ordersChapter,
    "Le tableau de production : une colonne par étape, de Nouvelles à Livrées.",
    "Voici maintenant les commandes. Le tableau de production a une colonne par étape, de la nouvelle commande jusqu'à la commande livrée.",
  );
  await capture(page, "tableau-commandes");
  await point(page, page.getByRole("link", { name: /CMD-2026-0801/ }));
  await say(
    page,
    ordersChapter,
    "Chaque carte : client, total, retrait ou livraison, paiement.",
    "Chaque carte indique le client, le total, le retrait ou la livraison, et l'état du paiement.",
  );
  await tap(page, page.getByRole("link", { name: /CMD-2026-0801/ }));
  await expect(page.getByRole("heading", { level: 1, name: "CMD-2026-0801" })).toBeVisible();
  await say(
    page,
    ordersChapter,
    "La commande : les options choisies, les fichiers, le client, le paiement.",
    "Dans la commande, vous retrouvez les options choisies, les fichiers, les coordonnées du client et le paiement.",
  );
  await point(page, page.getByRole("link", { name: "Télécharger" }).first());
  await say(
    page,
    ordersChapter,
    "Téléchargez le fichier d'impression du client.",
    "Téléchargez ici le fichier d'impression envoyé par le client.",
  );
  await capture(page, "commande");
  const bat = page.getByRole("region", { name: "BAT", exact: true });
  await scrollTo(page, bat);
  await say(
    page,
    ordersChapter,
    "Préparez le BAT, puis envoyez-le avec un mot pour le client.",
    "Une fois le BAT prêt, choisissez son fichier, ajoutez un petit mot pour le client, puis envoyez-le.",
  );
  await bat.getByLabel("Fichier du BAT (PDF ou image)").setInputFiles({
    name: "bat-cafe-zitouna-guide.pdf",
    mimeType: "application/pdf",
    buffer: await demoPdf("BAT · Café Zitouna", "Flyer A5 · version 1", [420, 595]),
  });
  await type(
    page,
    bat.getByLabel("Mot pour le client (facultatif)"),
    "Logo agrandi, couleurs vérifiées.",
  );
  await tap(page, bat.getByRole("button", { name: "Envoyer le BAT au client" }));
  await expect(page.getByText(/^BAT envoyé : le client le reçoit/)).toBeVisible({
    timeout: 15_000,
  });
  await say(
    page,
    ordersChapter,
    "Le client reçoit un e-mail avec le lien pour valider le BAT.",
    "La commande passe en « BAT envoyé », et le client reçoit un e-mail avec le lien pour le valider.",
  );
  await capture(page, "bat-envoye");

  await endPart();

  // 6. What the customer sees.
  await startPart("3-suivi");
  const customer = "6 · Côté client";
  const orderId = created.orders[0];
  await page.goto(`/compte/commandes/${orderId}?${signedQuery("order", String(orderId), 3600)}`);
  await say(
    page,
    customer,
    "Voici ce que voit le client en ouvrant le lien de l'e-mail.",
    "Voici ce que voit le client en ouvrant ce lien. Il n'a pas besoin de se connecter.",
  );
  await point(page, page.getByRole("link", { name: "Ouvrir le BAT" }));
  await say(
    page,
    customer,
    "Il ouvre le BAT, puis le valide ou demande une correction avec un commentaire.",
    "Il ouvre le BAT et le vérifie. Puis il le valide, ou demande une correction en expliquant ce qu'il faut changer.",
  );
  await capture(page, "client-bat");
  await tap(page, page.getByRole("button", { name: "Valider le BAT" }));
  await expect(page.getByText(/^BAT validé le/)).toBeVisible();
  await say(
    page,
    customer,
    "Validé : la commande passe en « BAT validé » et l'atelier est prévenu par e-mail.",
    "Dès qu'il valide, la commande passe en « BAT validé », et l'atelier reçoit un e-mail.",
  );

  // 7. Following the order up.
  const workshop = "7 · Suivi et fabrication";
  await page.goto(`/admin/commandes/${orderId}`);
  const orderFollow = page.getByRole("region", { name: "Suivi" });
  await say(
    page,
    workshop,
    "De retour au back office, la commande attend la production.",
    "De retour au back office, la commande est prête à partir en production.",
  );
  await point(page, orderFollow.getByLabel("Statut"));
  await orderFollow.getByLabel("Statut").selectOption({ label: "En production" });
  await say(
    page,
    workshop,
    "Changez le statut au fil du travail. Le client est prévenu par e-mail.",
    "Changez le statut au fil du travail : en production, prête, expédiée, livrée. Le client est prévenu par e-mail à chaque étape.",
  );
  await point(page, orderFollow.getByLabel("Paiement"));
  await orderFollow.getByLabel("Paiement").selectOption({ label: "payé" });
  await say(
    page,
    workshop,
    "Suivez aussi le paiement : en attente, preuve reçue, acompte payé, payé.",
    "Suivez aussi le paiement : en attente, preuve reçue, acompte payé, ou payé.",
  );
  await tap(page, orderFollow.getByRole("button", { name: "Enregistrer" }));
  await expect(orderFollow.getByText("Enregistré.")).toBeVisible();
  await capture(page, "suivi");
  await tap(page, page.getByRole("link", { name: "Fiche de fabrication" }));
  await say(
    page,
    workshop,
    "La fiche de fabrication, à imprimer pour l'atelier : options, fichiers, BAT, sans les prix.",
    "Ouvrez la fiche de fabrication et imprimez-la pour l'atelier. Elle reprend les options, les fichiers et le BAT, sans les prix.",
  );
  await capture(page, "fiche");
  await say(
    page,
    workshop,
    "Cochez chaque étape à la main : fichiers, BAT, impression, façonnage, emballage, remise.",
    "À l'atelier, cochez chaque étape à la main : fichiers vérifiés, BAT, impression, façonnage, emballage et remise.",
  );

  // 8. Settings and the rest.
  const settingsChapter = "8 · Paramètres";
  await tap(
    page,
    page.getByRole("navigation", { name: "Back office" }).getByRole("link", { name: "Paramètres" }),
  );
  await say(
    page,
    settingsChapter,
    "Les coordonnées de l'atelier affichées sur le site, la TVA, les e-mails reçus.",
    "Dans les paramètres, l'administrateur règle les coordonnées de l'atelier affichées sur le site, la TVA, et les adresses qui reçoivent les e-mails.",
  );
  await capture(page, "parametres");
  const payment = page.getByRole("region", { name: "Commandes et paiement" });
  await scrollTo(page, payment);
  await say(
    page,
    settingsChapter,
    "À remplir avant d'ouvrir la vente en ligne : RIB, D17 et acompte.",
    "Avant d'ouvrir la vente en ligne, remplissez les coordonnées pour le virement, le paiement D17, et l'acompte si vous en demandez un.",
  );
  await tap(
    page,
    page
      .getByRole("navigation", { name: "Back office" })
      .getByRole("link", { name: "Réalisations" }),
  );
  await say(
    page,
    "9 · Réalisations",
    "Une photo n'apparaît sur le site qu'avec l'accord du client.",
    "Enfin, les réalisations : une photo n'apparaît sur le site qu'une fois l'accord du client enregistré.",
  );
  await capture(page, "realisations");
  await say(
    page,
    "Fin",
    "Toute action est enregistrée dans le Journal. Bonne utilisation !",
    "Chaque action est enregistrée dans le journal : qui a fait quoi, et quand. Bonne utilisation !",
    800,
  );
  await endPart();
  await writeVoiceover();
  // The back office's guide page shows these (content/guide, served to the team only).
  await mkdir("content/guide", { recursive: true });
  for (const file of await readdir(out)) {
    if (/^(guide-.+\.webm|\d{2}-.+\.png)$/.test(file)) {
      await copyFile(`${out}/${file}`, `content/guide/${file}`);
    }
  }
});
