import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { APP_NAME } from "./app";
import { db, schema } from "@/db";

export const signupOpen = process.env.ALLOW_SIGNUP !== "false";

export const auth = betterAuth({
  appName: APP_NAME,
  // BETTER_AUTH_SECRET and BETTER_AUTH_URL are read from the environment.
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: !signupOpen,
    minPasswordLength: 10,
    maxPasswordLength: 128,
  },
  // Asks for the password again. Every table hangs off the user row, so nothing is left behind.
  user: { deleteUser: { enabled: true } },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  // Kept in the database so limits also hold when several server instances run.
  rateLimit: {
    enabled: process.env.NODE_ENV === "production" && process.env.E2E !== "1",
    storage: "database",
    customRules: { "/sign-in/email": { window: 60, max: 8 }, "/sign-up/email": { window: 3600, max: 10 } },
  },
  trustedOrigins: process.env.TRUSTED_ORIGINS?.split(",").map((o) => o.trim()).filter(Boolean),
  telemetry: { enabled: false },
  plugins: [nextCookies()],
});
