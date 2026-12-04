import { defineConfig, devices } from "@playwright/test";

// E2E (§18.3) against PLAYWRIGHT_BASE_URL (a Vercel preview in CI) or a local dev server.
// Projects match .github/workflows/e2e.yml: "Pixel 7", "iPhone 14", "Desktop Chrome".
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  // test-results/playwright.json feeds the "last result" column of docs/TRACE.md (guard G7, scripts/guards/trace.mjs).
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }], ["json", { outputFile: "test-results/playwright.json" }]]
    : [["list"], ["json", { outputFile: "test-results/playwright.json" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    serviceWorkers: "block",
  },
  projects: [
    { name: "Pixel 7", use: { ...devices["Pixel 7"] } },
    { name: "iPhone 14", use: { ...devices["iPhone 14"] } },
    { name: "Desktop Chrome", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
});
