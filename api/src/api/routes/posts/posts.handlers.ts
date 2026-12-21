import type {
  CreatePostRoute,
  DeletePostRoute,
  GetPostRoute,
  ListPostsRoute,
  UpdatePostRoute,
} from "./posts.routes";

import type { AppRouteHandler } from "@/types";

import * as HttpStatusCodes from "stoker/http-status-codes";

import {
  createPost,
  deletePost,
  getPost,
  listPosts,
  updatePost,
} from "./posts.services";

/**
 * `.handlers` read validated input, call services, and branch on `{ data, error }`.
 *
 * No SQL here and no validation here — the route already validated the request, and the
 * service owns the query. What a handler decides is the HTTP: which status, what message,
 * and who is allowed.
 */

export const listPostsHandler: AppRouteHandler<ListPostsRoute> = async (c) => {
  const { limit, mine, offset, published } = c.req.valid("query");
  const currentUser = c.get("currentUser")!;
  const db = c.get("drizzle");

  const { data, error } = await listPosts(db, {
    limit,
    offset,
    published,
    ...(mine && { authorId: currentUser.id }),
  });

  if (error) {
    c.get("logger").error({ err: error }, "failed to fetch posts");
    return c.json(
      { message: "Failed to fetch posts" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json({ ...data, limit, offset }, HttpStatusCodes.OK);
};

export const createPostHandler: AppRouteHandler<CreatePostRoute> = async (
  c,
) => {
  const values = c.req.valid("json");
  const currentUser = c.get("currentUser")!;
  const db = c.get("drizzle");

  const { data, error } = await createPost(db, currentUser.id, values);

  if (error) {
    c.get("logger").error({ err: error }, "failed to create post");
    return c.json(
      { message: "Failed to create post" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json(data, HttpStatusCodes.CREATED);
};

export const getPostHandler: AppRouteHandler<GetPostRoute> = async (c) => {
  const { id } = c.req.valid("param");
  const db = c.get("drizzle");

  const { data, error } = await getPost(db, id);

  if (error) {
    c.get("logger").error({ err: error }, "failed to fetch post");
    return c.json(
      { message: "Failed to fetch post" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  if (!data) {
    return c.json({ message: "Post not found" }, HttpStatusCodes.NOT_FOUND);
  }

  return c.json(data, HttpStatusCodes.OK);
};

/**
 * Reads before writing so that "no such post" and "not yours" are distinguishable.
 *
 * The one-query alternative — `UPDATE … WHERE id = ? AND author_id = ?` — cannot tell
 * those apart: both come back as zero rows, and answering 404 for a post that exists but
 * belongs to someone else is a lie the client cannot act on. The extra read is worth an
 * honest status code.
 */
export const updatePostHandler: AppRouteHandler<UpdatePostRoute> = async (
  c,
) => {
  const { id } = c.req.valid("param");
  const values = c.req.valid("json");
  const currentUser = c.get("currentUser")!;
  const db = c.get("drizzle");
  const logger = c.get("logger");

  const existing = await getPost(db, id);

  if (existing.error) {
    logger.error({ err: existing.error }, "failed to load post for update");
    return c.json(
      { message: "Failed to update post" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  if (!existing.data) {
    return c.json({ message: "Post not found" }, HttpStatusCodes.NOT_FOUND);
  }

  if (existing.data.authorId !== currentUser.id) {
    return c.json({ message: "Not your post" }, HttpStatusCodes.FORBIDDEN);
  }

  const { data, error } = await updatePost(db, id, values);

  if (error) {
    logger.error({ err: error }, "failed to update post");
    return c.json(
      { message: "Failed to update post" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  // Deleted between the read and the write. Rare, but the type says it can happen, so it
  // is answered rather than asserted away.
  if (!data) {
    return c.json({ message: "Post not found" }, HttpStatusCodes.NOT_FOUND);
  }

  return c.json(data, HttpStatusCodes.OK);
};

export const deletePostHandler: AppRouteHandler<DeletePostRoute> = async (
  c,
) => {
  const { id } = c.req.valid("param");
  const currentUser = c.get("currentUser")!;
  const db = c.get("drizzle");
  const logger = c.get("logger");

  const existing = await getPost(db, id);

  if (existing.error) {
    logger.error({ err: existing.error }, "failed to load post for delete");
    return c.json(
      { message: "Failed to delete post" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  if (!existing.data) {
    return c.json({ message: "Post not found" }, HttpStatusCodes.NOT_FOUND);
  }

  if (existing.data.authorId !== currentUser.id) {
    return c.json({ message: "Not your post" }, HttpStatusCodes.FORBIDDEN);
  }

  const { error } = await deletePost(db, id);

  if (error) {
    logger.error({ err: error }, "failed to delete post");
    return c.json(
      { message: "Failed to delete post" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.body(null, HttpStatusCodes.NO_CONTENT);
};
