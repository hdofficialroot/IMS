import { createLocalAccountIssuer } from "better-auth/db";
import { env, exports } from "cloudflare:workers";

import { createAuth } from "@/lib/auth";

/**
 * Shared harness for the route tests.
 *
 * Every test drives the real Worker through `exports.default.fetch` against a real local
 * D1, so middleware, validation, guards and SQL all run. Nothing here reaches into a
 * handler directly — a test that bypasses the stack would pass while the route it claims to
 * cover is unreachable, mis-guarded, or validating the wrong thing.
 */

const ORIGIN = "https://api.test";

/** The one password every fixture account shares, so the hash can be computed once. */
export const TEST_PASSWORD = "fixture-password-123";

/** Sends a request to the Worker under test. */
export const api = (path: string, init?: RequestInit) =>
  exports.default.fetch(`${ORIGIN}${path}`, init);

/** Builds a JSON request as `token`; pass `null` to send no Authorization header. */
export const as = (
  token: null | string,
  method: string,
  body?: unknown,
): RequestInit => ({
  method,
  headers: {
    "content-type": "application/json",
    ...(token && { authorization: `Bearer ${token}` }),
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

/**
 * Better Auth's scrypt costs ~48 ms per call, so hashing once and reusing it keeps a file
 * of fixtures from spending seconds in key derivation.
 */
let cachedHash: Promise<string> | undefined;

const passwordHash = () => {
  cachedHash ??= createAuth({
    AUTH_EMAIL_DOMAIN: "app.local",
    BETTER_AUTH_SECRET: "fixtures-only-secret-not-used-in-production-at-all",
    BETTER_AUTH_URL: ORIGIN,
    CORS_ORIGIN: ORIGIN,
    DB: env.DB,
  }).$context.then(ctx => ctx.password.hash(TEST_PASSWORD));

  return cachedHash;
};

/**
 * Empties every table, in foreign-key-safe order — children before parents, because D1
 * always enforces foreign keys and there is no way to switch them off.
 *
 * `rate_limit` is included deliberately: rate limiting is stored in D1 and sign-in allows
 * only a few attempts per window. Without clearing it, a file that signs several different
 * people in starts returning 429 partway through, and the failures look exactly like bad
 * credentials.
 *
 * Add new tables here as you add them. A forgotten table shows up as a test that passes
 * alone and fails when the file is run in full.
 */
export const resetDatabase = async (): Promise<void> => {
  for (const table of [
    "posts",
    "session",
    "account",
    "verification",
    "rate_limit",
    // `user` is a reserved word in SQLite, hence the quotes.
    "\"user\"",
  ]) {
    await env.DB.exec(`DELETE FROM ${table}`);
  }

  await env.DB.exec("DELETE FROM sqlite_sequence");
};

/** Resets just the sign-in rate limiter, between a heavy setup and the work under test. */
export const clearRateLimit = async (): Promise<void> => {
  await env.DB.exec("DELETE FROM rate_limit");
};

/**
 * Writes an account straight to D1, the way `scripts/seed.ts` phase 1 does.
 *
 * Direct insertion rather than `POST /api/auth/sign-up/email` because it is ~50 ms faster
 * per account and because it can set a `role`, which sign-up cannot.
 */
export const createAccount = async (options: {
  name: string;
  role?: string;
  username: string;
}): Promise<number> => {
  const now = Date.now();
  const hash = await passwordHash();

  const inserted = await env.DB.prepare(
    `INSERT INTO "user"
       (name, email, email_verified, created_at, updated_at,
        username, display_username, role, banned)
     VALUES (?, ?, 1, ?, ?, ?, ?, ?, 0)
     RETURNING id`,
  )
    .bind(
      options.name,
      `${options.username}@app.local`,
      now,
      now,
      options.username,
      options.name,
      options.role ?? "user",
    )
    .first<{ id: number }>();

  const id = inserted!.id;

  // `issuer` is required and uniquely indexed with `account_id`. Better Auth derives it
  // rather than storing a bare provider name, so that a local method can never collide
  // with an OAuth provider of the same name — hence the helper instead of a literal.
  await env.DB.prepare(
    `INSERT INTO account
       (issuer, account_id, provider_id, user_id, password, created_at, updated_at)
     VALUES (?, ?, 'credential', ?, ?, ?, ?)`,
  )
    .bind(
      createLocalAccountIssuer("credential"),
      String(id),
      id,
      hash,
      now,
      now,
    )
    .run();

  return id;
};

/** Signs in and returns the bearer token from the `set-auth-token` response header. */
export const signIn = async (username: string): Promise<string> => {
  const res = await api(
    "/api/auth/sign-in/username",
    as(null, "POST", { password: TEST_PASSWORD, username }),
  );

  const token = res.headers.get("set-auth-token");

  if (!token) {
    throw new Error(
      `sign-in failed for ${username} (HTTP ${res.status}): ${await res.text()}`,
    );
  }

  return token;
};

/** Creates an account and returns a token for it — the common two-step case. */
export const signedInAs = async (options: {
  name: string;
  role?: string;
  username: string;
}): Promise<{ id: number; token: string }> => {
  const id = await createAccount(options);
  return { id, token: await signIn(options.username) };
};
