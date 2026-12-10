import { mkdir } from "node:fs/promises";
import { parseArgs } from "node:util";
import { chromium, type BrowserContext } from "@playwright/test";
import { screenshotPlan } from "./screens-plan.ts";

// pnpm screens <route…> [--url http://localhost:3000] [--as staff@example.com]
// Full-page screenshots of each route at 1440 and 390 px, in French and Arabic, into .screens/.
// Needs a running server (`pnpm dev`). --as logs in first with that account's magic link, for
// back-office pages; the token is read from the database, so DATABASE_URL must point at the
// server's database.

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: "string", default: process.env.SCREENS_URL ?? "http://localhost:3000" },
    as: { type: "string" },
    out: { type: "string", default: ".screens" },
  },
});

if (positionals.length === 0) {
  console.error("Usage: pnpm screens <route…> [--url <base url>] [--as <email>]");
  console.error("Example: pnpm screens / /connexion --as owner@example.com");
  process.exit(1);
}

const base = values.url;
try {
  await fetch(base, { redirect: "manual" });
} catch {
  console.error(`No server at ${base}. Start one with \`pnpm dev\` or pass --url.`);
  process.exit(1);
}

async function logIn(context: BrowserContext, email: string) {
  const { desc, like } = await import("drizzle-orm");
  const { db, pool } = await import("../db/index.ts");
  const { verifications } = await import("../db/schema.ts");

  const response = await context.request.post(`${base}/api/auth/sign-in/magic-link`, {
    headers: { Origin: base },
    data: { email, callbackURL: "/" },
  });
  if (!response.ok()) throw new Error(`Magic link request failed: ${response.status()}`);
  const [row] = await db
    .select({ identifier: verifications.identifier })
    .from(verifications)
    .where(like(verifications.value, `%"${email.toLowerCase()}"%`))
    .orderBy(desc(verifications.createdAt))
    .limit(1);
  await pool.end();
  if (!row) throw new Error(`No magic link for ${email}: does the account exist and is it active?`);

  const token = row.identifier.replace("magic-link:", "");
  const verify = await context.request.get(
    `${base}/api/auth/magic-link/verify?token=${token}&callbackURL=%2F`,
    { maxRedirects: 0 },
  );
  if (verify.status() !== 302) throw new Error(`Login failed: ${verify.status()}`);
}

await mkdir(values.out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext();
if (values.as) await logIn(context, values.as);

const overflowing: string[] = [];
for (const shot of screenshotPlan(positionals, base, values.out)) {
  const page = await context.newPage();
  await page.setViewportSize({ width: shot.width, height: shot.height });
  const response = await page.goto(shot.url, { waitUntil: "load" });
  // Link prefetches can keep the network busy; don't wait on them forever.
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  // Next's dev badge isn't part of the page.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  // Scroll through the page so lazy images load, then wait for them.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    window.scrollTo(0, 0);
    await Promise.all(
      [...document.images].map((image) =>
        image.complete ? null : new Promise((resolve) => (image.onload = image.onerror = resolve)),
      ),
    );
    await document.fonts.ready;
  });
  await page.screenshot({ path: shot.file, fullPage: true });

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  if (scrollWidth > shot.width) overflowing.push(`${shot.file} (${scrollWidth}px wide)`);
  console.log(`${response?.status() ?? "—"}  ${shot.file}  ←  ${page.url()}`);
  await page.close();
}

await browser.close();
if (overflowing.length) {
  console.warn(`\nHorizontal scroll on:\n  ${overflowing.join("\n  ")}`);
  process.exitCode = 1;
}
