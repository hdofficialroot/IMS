import { createOpenApiRouter } from "@/lib/factories/create-openapi-router";

import {
  createPostHandler,
  deletePostHandler,
  getPostHandler,
  listPostsHandler,
  updatePostHandler,
} from "./posts.handlers";
import {
  createPostRoute,
  deletePostRoute,
  getPostRoute,
  listPostsRoute,
  updatePostRoute,
} from "./posts.routes";

/**
 * `.main` is wiring only — it pairs each route with its handler and exports the router.
 * Keeping it separate is what lets `app.ts` mount a feature with one import.
 */
export const postsRouter = createOpenApiRouter()
  .openapi(listPostsRoute, listPostsHandler)
  .openapi(createPostRoute, createPostHandler)
  .openapi(getPostRoute, getPostHandler)
  .openapi(updatePostRoute, updatePostHandler)
  .openapi(deletePostRoute, deletePostHandler);
