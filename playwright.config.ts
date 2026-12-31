import { defineConfig } from "@playwright/test";

const PORT = 3100;
// Set once: the test workers read this file again, and must find the same database.
process.env.DATABASE_URL = process.env.E2E_DB ??= `file:./.e2e/${Date.now()}.db`;
const baseURL = `http://localhost:${PORT}`;

/** Tests the production build (run `npm run build` first) against its own throwaway database. */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  reporter: "list",
  use: { baseURL, channel: "chrome", trace: "retain-on-failure", timezoneId: "Asia/Kolkata" },
  webServer: {
    command: `tsx scripts/setup.ts && next start -H 127.0.0.1 -p ${PORT}`,
    url: `${baseURL}/today`,
    reuseExistingServer: false,
    env: { DATABASE_URL: process.env.DATABASE_URL },
  },
});
