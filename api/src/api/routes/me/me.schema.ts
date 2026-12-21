import { z } from "@hono/zod-openapi";

/**
 * Has no table behind it — it is a projection of `user`, chosen field by field so that
 * adding a column to the table does not silently start returning it to every client.
 * That is why it lives here and not in `src/db/zod/`.
 */
export const meResponseSchema = z.object({
  id: z.number().openapi({ example: 1 }),
  name: z.string().openapi({ example: "Ada Lovelace" }),
  email: z.string().openapi({ example: "ada@example.com" }),
  username: z.string().nullable().openapi({ example: "ada" }),
  role: z.string().nullable().openapi({ example: "admin" }),
});
