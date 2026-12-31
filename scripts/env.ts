// Loads .env for scripts run outside Next.js. Variables already set win.
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
