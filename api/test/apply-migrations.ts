import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Runs once per test file, before any test, against that file's own isolated D1 instance.
// The migrations were read at config time and injected as the TEST_MIGRATIONS binding.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
