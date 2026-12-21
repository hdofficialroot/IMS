import { sql } from "drizzle-orm";
import { integer } from "drizzle-orm/sqlite-core";

/**
 * Column conventions taken from `auth.generated.ts`.
 *
 * Better Auth's CLI decides how its own tables store time, and this is the one part of the
 * schema nobody gets to argue with — so rather than pick a second convention for our tables
 * and end up with two, we read what the generator emits and reuse it.
 *
 * What it emits, and why each piece matters:
 *
 * - `mode: "timestamp_ms"` — D1 is SQLite and has no DATETIME. The column is an integer of
 *   epoch milliseconds; Drizzle converts to and from a `Date` at the edge. A plain
 *   `integer("created_at")` would hand JavaScript a number and every consumer would have to
 *   remember to wrap it.
 * - The SQL default, not `$defaultFn` — the value is computed by SQLite on INSERT, so a row
 *   written by a migration, by `wrangler d1 execute`, or by the seed's raw SQL gets a
 *   timestamp too. A JavaScript default only fires for inserts that go through Drizzle.
 * - `$onUpdate` for `updatedAt` — SQLite has no ON UPDATE clause, so this one genuinely
 *   has to happen in JavaScript. It applies to Drizzle updates only; raw SQL must set the
 *   column itself.
 *
 * Because these are `Date`s, they serialise to ISO 8601 strings in a JSON response —
 * `"2026-08-24T18:16:19.127Z"`, not a number. That is what `docs/API.md` documents and what
 * the UI types expect.
 */
export const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
};
