import type { AppBindings } from "@/types";

import { createMiddleware } from "hono/factory";

import { createAuth } from "@/lib/auth";

/**
 * Builds a Better Auth instance for this request and puts it on the context.
 *
 * Deliberately not a module-level singleton: Cloudflare bindings only exist inside a
 * request, and a shared instance leaves background tasks running against a stale
 * environment after the response is sent, which shows up as intermittent D1 errors.
 */
export const authMiddleware = () => {
  return createMiddleware<AppBindings>(async (c, next) => {
    c.set("auth", createAuth(c.env, c.executionCtx));
    await next();
  });
};
