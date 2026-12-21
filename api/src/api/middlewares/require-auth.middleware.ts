import type { AppBindings, CurrentUser } from "@/types";
import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import * as HttpStatusCodes from "stoker/http-status-codes";

import * as HttpStatusPhrases from "stoker/http-status-phrases";

import { user as userTable } from "@/db/schema";

/**
 * Resolves the session and loads the caller's live row into `c.var.currentUser`.
 *
 * The user is read from D1 on every request rather than trusted from the token. That is
 * what makes a role change or a deletion take effect on the very next request instead of
 * whenever the session happens to expire — a property worth the extra read, not an
 * inefficiency to optimise away.
 */
export const requireAuth = () => {
  return createMiddleware<AppBindings>(async (c, next) => {
    const session = await c.get("auth").api.getSession({
      headers: c.req.raw.headers,
    });

    if (!session) {
      return c.json(
        { message: HttpStatusPhrases.UNAUTHORIZED },
        HttpStatusCodes.UNAUTHORIZED,
      );
    }

    const db = c.get("drizzle");

    const [row] = await db
      .select({
        email: userTable.email,
        id: userTable.id,
        name: userTable.name,
        role: userTable.role,
        username: userTable.username,
      })
      .from(userTable)
      .where(eq(userTable.id, Number(session.user.id)))
      .limit(1);

    // The session is valid but the account is gone — treat as unauthenticated.
    if (!row) {
      return c.json(
        { message: HttpStatusPhrases.UNAUTHORIZED },
        HttpStatusCodes.UNAUTHORIZED,
      );
    }

    c.set("currentUser", row satisfies CurrentUser);
    await next();
    return;
  });
};

/**
 * Restricts a route to specific roles. Must run after `requireAuth()`.
 *
 *   middleware: [requireAuth(), requireRole("admin")]
 *
 * @public
 */
export const requireRole = (...roles: readonly string[]) => {
  return createMiddleware<AppBindings>(async (c, next) => {
    const currentUser = c.get("currentUser");

    if (!currentUser) {
      return c.json(
        { message: HttpStatusPhrases.UNAUTHORIZED },
        HttpStatusCodes.UNAUTHORIZED,
      );
    }

    if (!currentUser.role || !roles.includes(currentUser.role)) {
      return c.json(
        { message: HttpStatusPhrases.FORBIDDEN },
        HttpStatusCodes.FORBIDDEN,
      );
    }

    await next();
    return;
  });
};
