import { createOpenApiRouter } from "@/lib/factories/create-openapi-router";

import { getHealthHandler, getIndexHandler } from "./index.handlers";
import { getHealthRoute, getIndexRoute } from "./index.routes";

export const indexRouter = createOpenApiRouter()
  .openapi(getIndexRoute, getIndexHandler)
  .openapi(getHealthRoute, getHealthHandler);
