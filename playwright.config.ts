import { defineConfig, devices } from "@playwright/test";

// `next start` / `next dev` read PORT too, so `PORT=3001 pnpm e2e` works next to a running dev server.
const port = Number(process.env.PORT ?? 3000);

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: process.env.CI ? "pnpm start" : "pnpm dev",
    port,
    reuseExistingServer: !process.env.CI,
  },
});
