import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3099",
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } },
    },
    {
      name: "tablet-webkit",
      use: { ...devices["iPad (gen 7)"], viewport: { width: 768, height: 1024 } },
    },
    {
      name: "mobile-webkit",
      use: { ...devices["iPhone 13"], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command:
      // FREEZME_LLM_PROVIDER=local: plans come from the local experience graph, so runs are
      // repeatable and never spend model calls.
      "FREEZME_E2E_TEST_MODE=true FREEZME_E2E_RELAX_RATE_LIMITS=true FREEZME_LLM_PROVIDER=local FREEZME_ADMIN_EMAILS=e2e-admin@example.test npm run start -- -p 3099",
    url: "http://127.0.0.1:3099/api/health",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
