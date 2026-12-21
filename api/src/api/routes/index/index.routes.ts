import { createRoute } from "@hono/zod-openapi";
import * as HttpStatusCodes from "stoker/http-status-codes";
import jsonContent from "stoker/openapi/helpers/json-content";

import { healthResponseSchema, indexResponseSchema } from "./index.schema";

const tags = ["Index"];

export const getIndexRoute = createRoute({
  tags,
  path: "/",
  method: "get",
  summary: "API metadata",
  description: "Name, version and links to the OpenAPI document and docs UI.",
  responses: {
    [HttpStatusCodes.OK]: jsonContent(indexResponseSchema, "API metadata"),
  },
});

export const getHealthRoute = createRoute({
  tags,
  path: "/health",
  method: "get",
  summary: "Liveness and database check",
  description:
    "Runs a real query against D1. Returns 503 if the database is unreachable.",
  responses: {
    [HttpStatusCodes.OK]: jsonContent(
      healthResponseSchema,
      "Service is healthy",
    ),
    [HttpStatusCodes.SERVICE_UNAVAILABLE]: jsonContent(
      healthResponseSchema,
      "Database is unreachable",
    ),
  },
});

export type GetHealthRoute = typeof getHealthRoute;
export type GetIndexRoute = typeof getIndexRoute;
