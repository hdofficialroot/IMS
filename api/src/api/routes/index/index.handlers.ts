import type { GetHealthRoute, GetIndexRoute } from "./index.routes";
import type { AppRouteHandler } from "@/types";

import { sql } from "drizzle-orm";

import * as HttpStatusCodes from "stoker/http-status-codes";
import { APP_METADATA } from "@/config/app-metadata";
import { OPENAPI_CONFIG } from "@/config/open-api";

import { tryCatch } from "@/lib/result";

export const getIndexHandler: AppRouteHandler<GetIndexRoute> = (c) => {
  return c.json(
    {
      name: APP_METADATA.NAME,
      version: APP_METADATA.VERSION,
      description: APP_METADATA.DESCRIPTION,
      docs: {
        openapi: OPENAPI_CONFIG.specPath,
        ui: OPENAPI_CONFIG.docsPath,
      },
    },
    HttpStatusCodes.OK,
  );
};

/**
 * Deliberately runs a real query rather than answering `{ ok: true }` unconditionally.
 * A health check that cannot fail tells you nothing; this one distinguishes "the Worker is
 * up" from "the Worker is up and can reach its database".
 */
export const getHealthHandler: AppRouteHandler<GetHealthRoute> = async (c) => {
  const db = c.get("drizzle");

  const { error } = await tryCatch(() => db.run(sql`SELECT 1`));

  if (error) {
    c.get("logger").error({ err: error }, "health check: database unreachable");
    return c.json(
      { ok: false, db: "down" as const },
      HttpStatusCodes.SERVICE_UNAVAILABLE,
    );
  }

  return c.json({ ok: true, db: "up" as const }, HttpStatusCodes.OK);
};
