/**
 * Environment values that `wrangler types` cannot see.
 *
 * `worker-configuration.d.ts` is generated from `wrangler.jsonc`, so it knows about every
 * `vars` entry and every binding — but a **secret** is deliberately not in that file, and a
 * value that only exists in `.dev.vars` would type-check on a machine that happens to have
 * one and fail in CI, which has none.
 *
 * Declaring it here, committed, keeps `Cloudflare.Env` honest everywhere. Add a line for
 * every new secret; TypeScript merges this with the generated interface.
 */
declare global {
  namespace Cloudflare {
    interface Env {
      /** 32+ chars. Set with `npx wrangler secret put BETTER_AUTH_SECRET`. */
      BETTER_AUTH_SECRET: string;
    }
  }
}

export {};
