import { defineConfig, devices } from "@playwright/test";

const PORT = 3101;
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? {
          executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
          args: ["--no-sandbox", "--disable-dev-shm-usage"],
        }
      : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Production build, dedicated data dir, dev auth enabled: the analytics
    // funnel test needs the dev plan switch and a writable JSON store.
    // Built here with the test URL: canonical links and the sitemap are baked in at build time.
    command: `${process.env.E2E_SKIP_BUILD ? "" : "npx next build && "}npx next start -p ${PORT} -H 127.0.0.1`,
    // The E2E server intentionally enables dev auth, which /api/health now
    // reports as a production misconfiguration (503). Readiness is the page.
    url: `${baseURL}/`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      ALLOW_LOCAL_STORE: "true",
      ALLOW_DEV_AUTH: "true",
      ADMIN_EMAILS: "operator@example.test",
      // Ignore any TACT_ACCESS_CODE in .env.production.local: the interface
      // suite deliberately exercises the dev sign-in flow and its copy.
      TACT_ACCESS_CODE: "",
      AUTH_SECRET: "e2e-session-secret-not-for-production",
      API_KEY_PEPPER: "e2e-key-pepper-not-for-production",
      NEXT_PUBLIC_APP_URL: baseURL,
      LOCAL_DATA_DIR: ".data/e2e",
    },
  },
});
