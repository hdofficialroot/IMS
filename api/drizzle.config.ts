import { defineConfig } from "drizzle-kit";

/**
 * Remote D1, over the HTTP API. Used by `npm run db:studio`.
 *
 * `npm run db:generate` only needs `schema` / `out` / `dialect` — the credentials below
 * are unused for migration generation, and migrations are applied by
 * `wrangler d1 migrations apply`, never by drizzle-kit.
 */
export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "sqlite",
  driver: "d1-http",
  dbCredentials: {
    accountId: process.env["CLOUDFLARE_ACCOUNT_ID"] ?? "",
    databaseId: process.env["CLOUDFLARE_D1_DATABASE_ID"] ?? "",
    token: process.env["CLOUDFLARE_D1_TOKEN"] ?? "",
  },
});
