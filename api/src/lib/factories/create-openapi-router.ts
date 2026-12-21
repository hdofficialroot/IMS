import type { AppBindings } from "@/types";
import { OpenAPIHono } from "@hono/zod-openapi";

import defaultHook from "stoker/openapi/default-hook";

/**
 * Creates an OpenAPI-enabled Hono router with the app's defaults.
 *
 * Used for the root application *and* for every feature router, so request validation
 * behaves identically everywhere and a new route folder cannot accidentally opt out.
 */
export function createOpenApiRouter() {
  return new OpenAPIHono<AppBindings>({
    /** `/posts` and `/posts/` resolve to the same route. */
    strict: false,

    /** Returns a 422 carrying the Zod issues when request validation fails. */
    defaultHook,
  });
}
