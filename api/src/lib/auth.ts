import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
// `openAPI` has no dedicated subpath, unlike the three below — it is only exported from
// the barrel, so this one import is not individually tree-shakeable the way the others are.
import { openAPI } from "better-auth/plugins";
import { admin } from "better-auth/plugins/admin";
import { bearer } from "better-auth/plugins/bearer";
import { username } from "better-auth/plugins/username";
import { drizzle } from "drizzle-orm/d1";

import * as authSchema from "@/db/schema";
import { parseOrigins } from "@/lib/origins";

/**
 * The subset of the Worker environment this module needs.
 *
 * Declared structurally rather than imported from `@/config/env`: that module parses
 * `process.env` at load time, and both the Better Auth CLI and the seed script import this
 * file from plain Node, where those variables do not exist. Everything here comes from the
 * request's `c.env`.
 */
export type AuthEnv = {
  AUTH_EMAIL_DOMAIN: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CORS_ORIGIN: string;
  DB: D1Database;
};

/**
 * Only `waitUntil` is needed, and Hono's ExecutionContext is structurally narrower than
 * the Cloudflare one — so depend on the method rather than on either concrete type.
 */
type BackgroundTaskCtx = { waitUntil: (promise: Promise<unknown>) => void };

/** Roles the `admin` plugin treats as administrators. */
export const ADMIN_ROLES = ["admin"] as const;

/**
 * Builds a Better Auth instance for a single request.
 *
 * It is deliberately NOT a module-level singleton. Cloudflare bindings only exist inside a
 * request, and a shared instance leaves background tasks firing against a stale environment
 * after the response has been sent — which surfaces as intermittent, unreproducible D1
 * errors rather than as anything that points back here.
 */
export function createAuth(env: AuthEnv, ctx?: BackgroundTaskCtx) {
  const db = drizzle(env.DB);

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,

    // The CLI-generated schema is the source of truth and is handed straight back in, so
    // the adapter and the migrations cannot drift. Regenerate with `npm run auth:generate`
    // after changing any option below that affects the tables (plugins, `generateId`, …).
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: authSchema,
    }),

    emailAndPassword: {
      enabled: true,
      // Open sign-up. Flip to `true` for an invite-only or admin-provisioned app — then
      // accounts are created by an admin through the `admin` plugin's endpoints, or by the
      // seed script.
      disableSignUp: false,
      minPasswordLength: 8,
    },

    plugins: [
      // Adds `POST /api/auth/sign-in/username` and a unique `username` column, alongside
      // the email sign-in that is always available. Drop this plugin if you only want
      // email — and regenerate the schema afterwards.
      username(),
      // Adds `user.role`, banning, and admin-only user management endpoints.
      admin({ adminRoles: [...ADMIN_ROLES] }),
      // Lets a client send `Authorization: Bearer <token>` instead of a cookie. This is
      // what makes a separate-origin SPA work without third-party-cookie trouble.
      bearer(),
      // Documents the routes Better Auth owns, at `/api/auth/reference`. Our own spec at
      // /openapi.json cannot describe them — they are mounted as a catch-all handler, not
      // declared with `createRoute` — so without this the whole auth surface would be
      // undocumented.
      openAPI(),
    ],

    session: {
      // A signed copy of the session travels in the token, so most requests skip the
      // session lookup entirely. JWE because the payload carries the role.
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
        strategy: "jwe",
      },
      // Sensitive operations (password change, role change) require recent authentication
      // without having to shorten the session itself.
      freshAge: 60 * 60,
    },

    rateLimit: {
      enabled: true,
      // "memory" is meaningless on Workers — every isolate would keep its own counters and
      // the limit would be whatever the load balancer felt like that second.
      storage: "database",
    },

    trustedOrigins: parseOrigins(env.CORS_ORIGIN),

    advanced: {
      database: {
        // Integer primary keys, so foreign keys from application tables line up with the
        // rest of the schema instead of being text ids in an otherwise integer database.
        generateId: "serial",
      },
      // Let cleanup and rate-limit writes outlive the response instead of racing it.
      ...(ctx && {
        backgroundTasks: {
          handler: (promise: Promise<unknown>) => ctx.waitUntil(promise),
        },
      }),
    },
  });
}

/**
 * Static instance for the Better Auth CLI and the seed script **only**.
 *
 * `npm run auth:generate` imports this file and introspects the configuration to derive
 * the schema; `scripts/seed.ts` imports it to hash a password with Better Auth's own
 * hasher. Neither opens a database, so a stub binding and a throwaway secret are enough.
 *
 * Not used at runtime — every request builds its own instance via `createAuth`.
 */
export const auth = createAuth({
  AUTH_EMAIL_DOMAIN: "app.local",
  BETTER_AUTH_SECRET: "cli-schema-generation-only-not-a-real-secret",
  BETTER_AUTH_URL: "http://localhost:8787",
  CORS_ORIGIN: "http://localhost:8787",
  DB: {} as D1Database,
});
