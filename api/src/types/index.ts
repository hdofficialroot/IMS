import type { OpenAPIHono, RouteConfig, RouteHandler } from "@hono/zod-openapi";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { Schema } from "hono";
import type { PinoLogger } from "hono-pino";

import type * as schema from "@/db/schema";
import type { createAuth } from "@/lib/auth";

export type DrizzleD1WithSchema = DrizzleD1Database<typeof schema>;

/** @public */
export type Auth = ReturnType<typeof createAuth>;

/** The signed-in user, resolved once per request by `requireAuth`. */
export type CurrentUser = {
  email: string;
  id: number;
  name: string;
  role: null | string;
  username: null | string;
};

export type AppBindings = {
  Bindings: Cloudflare.Env;
  Variables: {
    auth: Auth;
    /** Set by `requireAuth`; absent on unauthenticated routes. */
    currentUser?: CurrentUser;
    drizzle: DrizzleD1WithSchema;
    logger: PinoLogger;
  };
};

// eslint-disable-next-line ts/no-empty-object-type -- Hono's own default for Schema
export type AppOpenApi<S extends Schema = {}> = OpenAPIHono<AppBindings, S>;

export type AppRouteHandler<R extends RouteConfig> = RouteHandler<
  R,
  AppBindings
>;
