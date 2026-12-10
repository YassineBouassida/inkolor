import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// The auth tests read the database (DATABASE_URL). The shell wins over .env.local.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// `next start` / `next dev` read PORT too, so `PORT=3001 pnpm e2e` works next to a running dev server.
const port = Number(process.env.PORT ?? 3000);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // One browser at a time: with two, the Next server on the dev machine stalled for ~10 s per
  // request under the load (pages timed out at random). The whole suite takes ~25 s anyway.
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: process.env.CI ? "pnpm start" : "pnpm dev",
    port,
    reuseExistingServer: !process.env.CI,
    // Magic links must point at this server. E2E=1 prints emails instead of sending them and
    // turns off the auth rate limit (the tests open more links per minute than it allows).
    env: { BETTER_AUTH_URL: baseURL, E2E: "1" },
  },
});
