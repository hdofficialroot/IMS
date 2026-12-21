import { createInsertSchema, createSelectSchema } from "drizzle-zod";

import { posts } from "@/db/schema";

/**
 * Request and response shapes derived from the table, so a column rename breaks the build
 * instead of quietly changing the contract.
 *
 * `authorId` is omitted from the insert schema deliberately: it comes from the session,
 * never from the request body. Accepting it would let any signed-in caller write a post as
 * somebody else.
 */
export const postSchemas = {
  select: createSelectSchema(posts),

  insert: createInsertSchema(posts, {
    title: field =>
      field.trim().min(1, "Title is required").max(200, "Title too long"),
    body: field => field.trim().min(1, "Body is required"),
  }).omit({
    id: true,
    authorId: true,
    createdAt: true,
    updatedAt: true,
  }),
};

/** Every field optional — a PATCH that sends only what changed. */
export const postUpdateSchema = postSchemas.insert.partial();
