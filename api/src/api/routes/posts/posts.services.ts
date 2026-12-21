import type { NewPost, Post } from "@/db/schema";

import type { Result } from "@/lib/result";
import type { DrizzleD1WithSchema } from "@/types";
import { and, count, desc, eq } from "drizzle-orm";

import { posts } from "@/db/schema";
import { tryCatch } from "@/lib/result";

/**
 * Services take the database client as their FIRST argument and return `Result<T>`.
 *
 * That is the whole convention. They never touch the Hono context, never decide a status
 * code, and never throw for an expected outcome — "no such row" is `data: null`, not an
 * error. Everything above them (which HTTP status, whose post this is, what the client is
 * told) is the handler's job.
 */

export type ListPostsOptions = {
  authorId?: number;
  limit: number;
  offset: number;
  published?: boolean;
};

/**
 * A page of posts, newest first, plus the unpaginated total so the client can render
 * "showing 1–20 of 143" without a second round trip.
 *
 * The two queries run in parallel: they are independent, and D1 charges by rows read
 * rather than by connection time, so there is nothing to gain by serialising them.
 */
export const listPosts = async (
  db: DrizzleD1WithSchema,
  options: ListPostsOptions,
): Promise<Result<{ items: Post[]; total: number }>> => {
  const { authorId, limit, offset, published } = options;

  const filters = [
    authorId === undefined ? undefined : eq(posts.authorId, authorId),
    published === undefined ? undefined : eq(posts.published, published),
  ].filter(Boolean);

  const where = filters.length > 0 ? and(...filters) : undefined;

  return await tryCatch(async () => {
    const [items, [totals]] = await Promise.all([
      db
        .select()
        .from(posts)
        .where(where)
        .orderBy(desc(posts.createdAt), desc(posts.id))
        .limit(limit)
        .offset(offset),
      db.select({ value: count() }).from(posts).where(where),
    ]);

    return { items, total: totals?.value ?? 0 };
  });
};

/** One post, or `null` when there is no such row. Absence is not an error. */
export const getPost = async (
  db: DrizzleD1WithSchema,
  id: number,
): Promise<Result<null | Post>> => {
  return await tryCatch(async () => {
    const [row] = await db
      .select()
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);
    return row ?? null;
  });
};

/**
 * `authorId` is a separate argument rather than part of `values` on purpose — it comes
 * from the session, and keeping it out of the request-shaped object makes it impossible
 * to accidentally let a client supply it.
 */
export const createPost = async (
  db: DrizzleD1WithSchema,
  authorId: number,
  values: Omit<NewPost, "authorId">,
): Promise<Result<Post>> => {
  return await tryCatch(async () => {
    const [created] = await db
      .insert(posts)
      .values({ ...values, authorId })
      .returning();

    if (!created) {
      throw new Error("Insert returned no row");
    }

    return created;
  });
};

export const updatePost = async (
  db: DrizzleD1WithSchema,
  id: number,
  values: Partial<Omit<NewPost, "authorId" | "id">>,
): Promise<Result<null | Post>> => {
  return await tryCatch(async () => {
    const [updated] = await db
      .update(posts)
      .set(values)
      .where(eq(posts.id, id))
      .returning();

    return updated ?? null;
  });
};

/** `true` if a row was removed, `false` if there was nothing to remove. */
export const deletePost = async (
  db: DrizzleD1WithSchema,
  id: number,
): Promise<Result<boolean>> => {
  return await tryCatch(async () => {
    const deleted = await db.delete(posts).where(eq(posts.id, id)).returning({
      id: posts.id,
    });

    return deleted.length > 0;
  });
};
