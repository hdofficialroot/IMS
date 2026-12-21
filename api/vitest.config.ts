import path from "node:path";
import {
  cloudflareTest,
  readD1Migrations,
} from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

/**
 * Tests run inside workerd (not Node), against a real local D1.
 *
 * The migrations in `src/db/migrations` are read here, at config time, and applied per
 * test file by `test/apply-migrations.ts` — so the suite exercises exactly the schema the
 * app ships, and each file gets its own isolated database.
 */
export default defineConfig(async () => {
  const migrationsDir = path.join(import.meta.dirname, "src/db/migrations");
  const migrations = await readD1Migrations(migrationsDir);

  if (migrations.length === 0) {
    throw new Error(
      `No migrations in ${migrationsDir}. Run \`npm run db:generate\` first — `
      + `the tests create their schema from these files, so an empty directory means `
      + `every query fails with "no such table".`,
    );
  }

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            // Pinned here so the suite is hermetic. Otherwise it reads `.dev.vars`, which
            // is gitignored and absent in CI, and falls back to the `vars` in
            // wrangler.jsonc — where CORS_ORIGIN and BETTER_AUTH_URL are deliberately
            // invalid placeholders, so Better Auth refuses to start and every
            // authenticated test fails on a machine that simply has not been set up yet.
            AUTH_EMAIL_DOMAIN: "app.local",
            BETTER_AUTH_SECRET:
              "test-suite-secret-not-used-outside-vitest-at-all",
            BETTER_AUTH_URL: "https://api.test",
            CORS_ORIGIN: "https://api.test",
          },
        },
      }),
    ],
    resolve: {
      alias: {
        "@": path.join(import.meta.dirname, "src"),
      },
    },
    test: {
      setupFiles: ["./test/apply-migrations.ts"],
      // Password hashing is deliberately slow (~48 ms per scrypt call), and a test that
      // signs several people in spends most of its time there. The 5 s default is enough
      // in isolation but not when files run concurrently.
      testTimeout: 20_000,
    },
  };
});
