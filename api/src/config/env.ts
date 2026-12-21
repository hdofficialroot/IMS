import { z } from "zod";

import { parseOrigins } from "@/lib/origins";

/**
 * Scalar configuration, read from `process.env` and validated once at module load.
 *
 * Wrangler surfaces `vars`, `.dev.vars` and secrets on `process.env` when the
 * `nodejs_compat` flag is set. Cloudflare *bindings* (D1, R2, KV) are NOT here — those
 * live on `c.env` and are reached through middleware, because module-scope binding access
 * is not reliable on Workers.
 *
 * Parsing at module scope is deliberate: a missing or malformed variable fails the Worker
 * at startup, where it is one obvious error, rather than on the first request that happens
 * to need it.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production"]).default("production"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  /** Comma-separated list of browser origins allowed to call this API. */
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
});

export const env = envSchema.parse(process.env);

export const corsOrigins = parseOrigins(env.CORS_ORIGIN);
