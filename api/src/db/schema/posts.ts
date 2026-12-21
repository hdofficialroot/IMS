import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth.generated";
import { timestamps } from "./columns";

/**
 * The example domain table. Delete it, or rename it into whatever this app is actually
 * about — it exists to show the full path from table to route: schema → Zod → service →
 * handler → route → test.
 *
 * D1 is SQLite, which has no BOOLEAN and no DATETIME. Drizzle's `mode` maps them onto the
 * integers SQLite actually stores, and getting that wrong is the most common D1 mistake: a
 * plain `integer("published")` hands JavaScript a 0 or 1 rather than a boolean.
 */
export const posts = sqliteTable(
  "posts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title", { length: 200 }).notNull(),
    body: text("body").notNull(),
    published: integer("published", { mode: "boolean" })
      .default(false)
      .notNull(),
    // Foreign keys are ALWAYS enforced in D1 — there is no `PRAGMA foreign_keys = off`.
    // `cascade` means deleting an account takes its posts with it; use `restrict` when the
    // row must not disappear silently.
    authorId: integer("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Same `createdAt` / `updatedAt` the Better Auth CLI generates for its own tables.
    // See `columns.ts` — one convention for the whole schema, and it is not ours to invent.
    ...timestamps,
  },
  // "List posts, newest first" is the query this table exists to serve, so it gets the
  // index. Without it every listing is a full scan, which D1 bills you for by rows read.
  table => [
    index("posts_author_created_idx").on(table.authorId, table.createdAt),
  ],
);

export type NewPost = typeof posts.$inferInsert;
export type Post = typeof posts.$inferSelect;
