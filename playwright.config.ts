import { defineConfig } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

/** Tests the production build (run `npm run build` first) against its own throwaway database. */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  reporter: "list",
  use: { baseURL, channel: "chrome", trace: "retain-on-failure", timezoneId: "Asia/Kolkata" },
  webServer: {
    command: `tsx scripts/setup.ts && next start -p ${PORT}`,
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: `file:./.e2e/${Date.now()}.db`,
      BETTER_AUTH_SECRET: "end-to-end-tests-only-0123456789abcdef",
      BETTER_AUTH_URL: baseURL,
      E2E: "1",
    },
  },
});
