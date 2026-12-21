import { indexRouter } from "@/api/routes/index/index.main";
import { meRouter } from "@/api/routes/me/me.main";
import { postsRouter } from "@/api/routes/posts/posts.main";
import { createApplication } from "@/lib/factories/create-application";

const app = createApplication();

/** Every feature router. Adding a feature is one import and one line here. */
const apiRoutes = [indexRouter, meRouter, postsRouter] as const;

apiRoutes.forEach(route => app.route("/", route));

/**
 * The union of every mounted router, for Hono's RPC client.
 *
 * Nothing in this template consumes it, but it is free and losing it is silent — a client
 * would only discover the app had no exported route type when someone tried to build one:
 *
 *   import { hc } from "hono/client";
 *   import type { AppRouteType } from "app-api/app";
 *   const client = hc<AppRouteType>("https://app-api.example.workers.dev");
 *
 * That gets paths, params and response shapes checked against the routes themselves, so a
 * rename breaks the build instead of 404ing at runtime.
 *
 * It has to be a union of the routers rather than `typeof app`, because they are mounted
 * with `forEach` — Hono only accumulates route types through *chained* `.route()` calls,
 * and that chain is not captured here.
 */
export type AppRouteType = (typeof apiRoutes)[number];

export default app;
