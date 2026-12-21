/**
 * The complete database schema, in one place.
 *
 * `drizzle(env.DB, { schema })` and `drizzle.config.ts` both point here, so the runtime
 * client and the migration generator can never see different tables.
 *
 * `auth.generated.ts` is produced by the Better Auth CLI and must never be hand-edited —
 * regenerate it with `npm run auth:generate` after changing anything in `src/lib/auth.ts`
 * that affects the tables. Anything you need alongside those tables goes in its own file
 * here and is re-exported below.
 */
export * from "./auth.generated";
export * from "./columns";
export * from "./posts";
