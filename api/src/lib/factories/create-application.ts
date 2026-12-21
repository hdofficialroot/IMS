import { cors } from "hono/cors";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import notFound from "stoker/middlewares/not-found";
import onError from "stoker/middlewares/on-error";
import serveEmojiFavicon from "stoker/middlewares/serve-emoji-favicon";

import { authMiddleware } from "@/api/middlewares/auth.middleware";
import { dbMiddleware } from "@/api/middlewares/db.middleware";
import { loggerMiddleware } from "@/api/middlewares/logger.middleware";
import { corsOrigins } from "@/config/env";
import { createOpenApiRouter } from "@/lib/factories/create-openapi-router";
import { registerOpenApiSpec } from "@/lib/integrations/register-openapi-spec";
import { registerScalarUI } from "@/lib/integrations/register-scalar-ui";

/**
 * Builds the root application: global middleware, the auth mount, error handling and docs.
 *
 * Order matters. `dbMiddleware` and `authMiddleware` run before any route, so every handler
 * can rely on `c.get("drizzle")` and `c.get("auth")` existing.
 */
export function createApplication() {
  const app = createOpenApiRouter();

  app
    .use(
      cors({
        origin: corsOrigins,
        allowMethods: ["GET", "POST", "PATCH", "DELETE"],
        allowHeaders: ["Content-Type", "Authorization"],
        // Better Auth returns the session token in this header, and a browser cannot read
        // a response header cross-origin unless it is explicitly exposed — without this,
        // sign-in succeeds and the client still ends up with no token.
        exposeHeaders: ["set-auth-token"],
        maxAge: 86_400,
      }),
    )
    .use(secureHeaders())
    .use(requestId())
    .use(serveEmojiFavicon("🚀"))
    .use(loggerMiddleware())
    .use(dbMiddleware())
    .use(authMiddleware())

    .onError(onError)
    .notFound(notFound);

  // Better Auth owns everything under its basePath: sign-up, sign-in, sign-out, session
  // and the admin-plugin operations. Mounted before the OpenAPI routers because it does its
  // own routing and is not described by our spec.
  app.on(["GET", "POST"], "/api/auth/*", c =>
    c.get("auth").handler(c.req.raw));

  registerOpenApiSpec(app);
  registerScalarUI(app);

  return app;
}
