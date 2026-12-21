import type { D1Migration } from "@cloudflare/vitest-pool-workers";

declare global {
  namespace Cloudflare {
    interface Env {
      /** Migrations read at config time and injected as a binding by vitest.config.ts. */
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}

export {};
