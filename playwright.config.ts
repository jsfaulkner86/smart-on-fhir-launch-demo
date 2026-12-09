import { defineConfig, devices } from "@playwright/test";

const ci = !!process.env.CI;
/** Set to test a deployed copy (for example the live GitHub Pages demo) instead of a local build. */
const deployed = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  retries: 1,
  timeout: 60_000,
  reporter: ci ? "github" : "list",
  use: { baseURL: deployed ?? "http://localhost:4173", trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      // In CI, Playwright's own Chromium; locally, the Chrome already installed (no extra download).
      use: { ...devices["Desktop Chrome"], ...(ci ? {} : { channel: "chrome" }) },
    },
  ],
  webServer: deployed
    ? undefined
    : {
        command: "npm run build && npm run preview -- --port 4173 --strictPort",
        url: "http://localhost:4173",
        reuseExistingServer: !ci,
        timeout: 120_000,
      },
});
