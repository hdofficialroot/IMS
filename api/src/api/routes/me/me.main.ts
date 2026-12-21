import { createOpenApiRouter } from "@/lib/factories/create-openapi-router";

import { getMeHandler } from "./me.handlers";
import { getMeRoute } from "./me.routes";

export const meRouter = createOpenApiRouter().openapi(getMeRoute, getMeHandler);
