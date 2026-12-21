import type { AppBindings } from "@/types";
import { drizzle } from "drizzle-orm/d1";

import { createMiddleware } from "hono/factory";

import * as schema from "@/db/schema";

/**
 * Binds a Drizzle client to the request, reading the D1 binding from `c.env`.
 *
 * Services take this client as their first argument, so nothing in the codebase reaches
 * for a global connection — which is what makes them trivially testable and what keeps
 * binding access inside a request, where Workers requires it to be.
 */
export const dbMiddleware = () => {
  return createMiddleware<AppBindings>(async (c, next) => {
    c.set("drizzle", drizzle(c.env.DB, { schema }));
    await next();
  });
};
