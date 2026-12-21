import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "drizzle-kit";

const D1_STATE_DIR = ".wrangler/state/v3/d1/miniflare-D1DatabaseObject";

/**
 * Miniflare names the local SQLite file after a hash of the database id, so it differs per
 * database and changes whenever the database is recreated. Discovering it rather than
 * hardcoding the hash is what lets this survive `npm run db:reset:local`.
 */
function findLocalD1File(): string {
  if (!existsSync(D1_STATE_DIR)) {
    throw new Error(
      `No local D1 state at ${D1_STATE_DIR}. Run \`npm run db:migrate:local\` first.`,
    );
  }

  const sqliteFiles = readdirSync(D1_STATE_DIR).filter(file =>
    file.endsWith(".sqlite"),
  );

  if (sqliteFiles.length === 0) {
    throw new Error(
      `No .sqlite file in ${D1_STATE_DIR}. Run \`npm run db:migrate:local\` first.`,
    );
  }

  return join(D1_STATE_DIR, sqliteFiles[0]!);
}

/** Local miniflare D1, for `npm run db:studio:local`. */
export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: findLocalD1File(),
  },
});
