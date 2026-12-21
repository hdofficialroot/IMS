import { createRoute, z } from "@hono/zod-openapi";
import * as HttpStatusCodes from "stoker/http-status-codes";
import jsonContent from "stoker/openapi/helpers/json-content";
import jsonContentRequired from "stoker/openapi/helpers/json-content-required";
import createErrorSchema from "stoker/openapi/schemas/create-error-schema";
import createMessageObjectSchema from "stoker/openapi/schemas/create-message-object";
import IdParamsSchema from "stoker/openapi/schemas/id-params";

import { requireAuth } from "@/api/middlewares/require-auth.middleware";
import { postSchemas, postUpdateSchema } from "@/db/zod";
import { authorizationHeaderSchema } from "@/lib/openapi/schemas";

/**
 * `.routes` declares the contract and NOTHING else — path, method, middleware, request
 * shape, and **every** status code the handler can return.
 *
 * The status list is not documentation that can drift: `AppRouteHandler<typeof thisRoute>`
 * makes TypeScript reject a `c.json(...)` whose status or body is not declared here. Adding
 * a failure path to a handler therefore starts by adding it here.
 */

const basePath = "/posts";
const tags = ["Posts"];

const unauthorized = createMessageObjectSchema("Unauthorized");
const forbidden = createMessageObjectSchema("Not your post");
const notFound = createMessageObjectSchema("Post not found");

const listQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .openapi({
      param: { name: "limit", in: "query", required: false },
      description: "Page size, 1–100.",
      example: 20,
    }),
  offset: z.coerce
    .number()
    .int()
    .min(0)
    .default(0)
    .openapi({
      param: { name: "offset", in: "query", required: false },
      description: "Rows to skip.",
      example: 0,
    }),
  mine: z
    .stringbool()
    .optional()
    .openapi({
      param: { name: "mine", in: "query", required: false },
      description: "Only the signed-in user's own posts.",
      example: true,
    }),
  published: z
    .stringbool()
    .optional()
    .openapi({
      param: { name: "published", in: "query", required: false },
      description: "Filter by published state. Omit for both.",
      example: true,
    }),
});

const listResponseSchema = z.object({
  items: z.array(postSchemas.select),
  total: z
    .number()
    .openapi({ description: "Rows matching the filter, ignoring paging." }),
  limit: z.number(),
  offset: z.number(),
});

export const listPostsRoute = createRoute({
  tags,
  path: basePath,
  method: "get",
  summary: "List posts",
  description: "Newest first. Paginated, with the unpaginated total alongside.",
  middleware: [requireAuth()],
  request: {
    headers: authorizationHeaderSchema,
    query: listQuerySchema,
  },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(listResponseSchema, "A page of posts"),
    [HttpStatusCodes.UNAUTHORIZED]: jsonContent(unauthorized, "Not signed in"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(listQuerySchema),
      "Invalid query parameters",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: jsonContent(
      createMessageObjectSchema("Failed to fetch posts"),
      "Failed to fetch posts",
    ),
  },
});

export const createPostRoute = createRoute({
  tags,
  path: basePath,
  method: "post",
  summary: "Create a post",
  description: "The author is taken from the session, never from the body.",
  middleware: [requireAuth()],
  request: {
    headers: authorizationHeaderSchema,
    body: jsonContentRequired(postSchemas.insert, "The post to create"),
  },
  responses: {
    [HttpStatusCodes.CREATED]: jsonContent(
      postSchemas.select,
      "The created post",
    ),
    [HttpStatusCodes.UNAUTHORIZED]: jsonContent(unauthorized, "Not signed in"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(postSchemas.insert),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: jsonContent(
      createMessageObjectSchema("Failed to create post"),
      "Failed to create post",
    ),
  },
});

export const getPostRoute = createRoute({
  tags,
  path: `${basePath}/{id}`,
  method: "get",
  summary: "Get one post",
  middleware: [requireAuth()],
  request: {
    headers: authorizationHeaderSchema,
    params: IdParamsSchema,
  },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(postSchemas.select, "The post"),
    [HttpStatusCodes.UNAUTHORIZED]: jsonContent(unauthorized, "Not signed in"),
    [HttpStatusCodes.NOT_FOUND]: jsonContent(notFound, "No such post"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(IdParamsSchema),
      "Invalid id",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: jsonContent(
      createMessageObjectSchema("Failed to fetch post"),
      "Failed to fetch post",
    ),
  },
});

export const updatePostRoute = createRoute({
  tags,
  path: `${basePath}/{id}`,
  method: "patch",
  summary: "Update a post",
  description: "Only the author may edit. Send only the fields that changed.",
  middleware: [requireAuth()],
  request: {
    headers: authorizationHeaderSchema,
    params: IdParamsSchema,
    body: jsonContentRequired(postUpdateSchema, "The fields to change"),
  },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(postSchemas.select, "The updated post"),
    [HttpStatusCodes.UNAUTHORIZED]: jsonContent(unauthorized, "Not signed in"),
    [HttpStatusCodes.FORBIDDEN]: jsonContent(forbidden, "Not the author"),
    [HttpStatusCodes.NOT_FOUND]: jsonContent(notFound, "No such post"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(postUpdateSchema),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: jsonContent(
      createMessageObjectSchema("Failed to update post"),
      "Failed to update post",
    ),
  },
});

export const deletePostRoute = createRoute({
  tags,
  path: `${basePath}/{id}`,
  method: "delete",
  summary: "Delete a post",
  description: "Only the author may delete.",
  middleware: [requireAuth()],
  request: {
    headers: authorizationHeaderSchema,
    params: IdParamsSchema,
  },
  responses: {
    // 204 carries no body, so it is declared without `jsonContent`.
    [HttpStatusCodes.NO_CONTENT]: { description: "Deleted" },
    [HttpStatusCodes.UNAUTHORIZED]: jsonContent(unauthorized, "Not signed in"),
    [HttpStatusCodes.FORBIDDEN]: jsonContent(forbidden, "Not the author"),
    [HttpStatusCodes.NOT_FOUND]: jsonContent(notFound, "No such post"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(IdParamsSchema),
      "Invalid id",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: jsonContent(
      createMessageObjectSchema("Failed to delete post"),
      "Failed to delete post",
    ),
  },
});

export type CreatePostRoute = typeof createPostRoute;
export type DeletePostRoute = typeof deletePostRoute;
export type GetPostRoute = typeof getPostRoute;
export type ListPostsRoute = typeof listPostsRoute;
export type UpdatePostRoute = typeof updatePostRoute;
