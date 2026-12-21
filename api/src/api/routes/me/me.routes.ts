import { createRoute } from "@hono/zod-openapi";
import * as HttpStatusCodes from "stoker/http-status-codes";
import jsonContent from "stoker/openapi/helpers/json-content";
import createMessageObjectSchema from "stoker/openapi/schemas/create-message-object";

import { requireAuth } from "@/api/middlewares/require-auth.middleware";
import { authorizationHeaderSchema } from "@/lib/openapi/schemas";

import { meResponseSchema } from "./me.schema";

export const getMeRoute = createRoute({
  tags: ["Me"],
  path: "/me",
  method: "get",
  summary: "The signed-in user",
  description:
    "Resolves the bearer token to the live account row. 401 if the token is missing, "
    + "invalid, or belongs to an account that has since been deleted.",
  middleware: [requireAuth()],
  request: {
    headers: authorizationHeaderSchema,
  },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(meResponseSchema, "The signed-in user"),
    [HttpStatusCodes.UNAUTHORIZED]: jsonContent(
      createMessageObjectSchema("Unauthorized"),
      "Not signed in",
    ),
  },
});

export type GetMeRoute = typeof getMeRoute;
