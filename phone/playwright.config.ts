import path from "node:path";
import { defineConfig } from "@playwright/test";

// The same tests as the laptop app, on the phone build, with Vite standing in for the phone's database.
const root = path.join(import.meta.dirname, "..");
process.env.E2E_DB ??= path.join(root, `.e2e/phone-${Date.now()}.db`).replaceAll("\\", "/");
process.env.DATABASE_URL = `file:${process.env.E2E_DB}`;
const baseURL = "http://127.0.0.1:3220";

export default defineConfig({
  testDir: "..",
  testMatch: ["e2e/*.spec.ts", "phone/e2e/*.spec.ts"],
  outputDir: "../test-results/phone",
  timeout: 60_000,
  workers: 1,
  reporter: "list",
  // These ask a server for something, and the phone has none.
  grepInvert: /only for this computer|export: everything|left open overnight/,
  use: { baseURL, channel: "chrome", trace: "retain-on-failure", timezoneId: "Asia/Kolkata" },
  webServer: {
    command: "npx tsx scripts/migrate.ts && node phone/node_modules/vite/bin/vite.js phone --config phone/vite.config.ts",
    cwd: root,
    url: baseURL,
    reuseExistingServer: false,
    env: { DATABASE_URL: process.env.DATABASE_URL, PHONE_DB: process.env.E2E_DB },
  },
});
