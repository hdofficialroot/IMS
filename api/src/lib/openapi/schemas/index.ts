import { z } from "@hono/zod-openapi";

/**
 * Declares the bearer token on a route so Scalar's "Send" button has somewhere to put it.
 *
 * Add it to `request.headers` on every authenticated route — it is documentation, not
 * enforcement; `requireAuth()` is what actually rejects a missing token.
 */
export const authorizationHeaderSchema = z.object({
  Authorization: z
    .string()
    .regex(/^Bearer\s.+/)
    .openapi({
      description:
        "Bearer token returned in the `set-auth-token` header at sign-in.",
      example: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    }),
});
