import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import tailwind from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

const here = import.meta.dirname;
const at = (p: string) => path.join(here, "src", p);

/** Plays the part of the phone's database while the app runs in a desktop browser. Never part of the built app. */
function sqlite(): Plugin {
  return {
    name: "sqlite",
    apply: "serve",
    configureServer(server) {
      const file = process.env.PHONE_DB ?? path.join(here, ".data/phone.db");
      mkdirSync(path.dirname(file), { recursive: true });
      const db = new DatabaseSync(file, { timeout: 5000 });
      server.middlewares.use("/__sql", async (req, res) => {
        let body = "";
        for await (const chunk of req) body += chunk;
        try {
          const { sql, params } = JSON.parse(body) as { sql: string; params: SQLInputValue[] };
          const statement = db.prepare(sql);
          statement.setReturnArrays(true);
          res.end(JSON.stringify({ rows: statement.all(...params.map((p) => (typeof p === "boolean" ? Number(p) : p))) }));
        } catch (error) {
          res.end(JSON.stringify({ error: String(error) }));
        }
      });
    },
  };
}

export default defineConfig({
  root: here,
  plugins: [tailwind(), sqlite()],
  resolve: {
    dedupe: ["react", "react-dom", "drizzle-orm"],
    alias: [
      { find: /^next\/(link|navigation|cache|headers)$/, replacement: at("next/$1") },
      { find: "server-only", replacement: at("next/server-only.ts") },
      { find: /^@\/db$/, replacement: at("db.ts") },
      { find: "@/components/device", replacement: at("device.tsx") },
      { find: /^(@\/server|\.)\/session$/, replacement: at("session.ts") },
      { find: "@", replacement: path.join(here, "../src") },
    ],
  },
  server: { port: 3220, strictPort: true, host: "127.0.0.1", fs: { allow: [path.join(here, "..")] } },
  build: { target: "chrome111", chunkSizeWarningLimit: 2000 },
});
