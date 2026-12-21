# Database conventions

How tables are written in `api/src/db/schema/`, and why each rule is what it is.

The short version: **Better Auth's CLI decides how its own tables look, and we follow it
rather than inventing a second convention.** Half this schema is generated; a codebase where
the generated half and the hand-written half store time differently is one where every query
and every JSON response has to be read twice.

## The one rule that is not ours to change

`src/db/schema/auth.generated.ts` is produced by the Better Auth CLI:

```bash
npm run auth:generate     # reads src/lib/auth.ts, writes auth.generated.ts
npm run db:generate       # the migration for whatever changed
```

**Never hand-edit it. Never copy one in from another project or another version.** It has to
be generated against the `better-auth` actually installed, because those tables change
between releases — 1.7 added a required `account.issuer`, uniquely indexed with `account_id`.
A stale schema does not fail at build time. It type-checks, deploys, and then returns **500
with an empty body on every single sign-in**, which is about as unhelpful as a failure gets.

Re-run both commands after any `better-auth` upgrade, and after changing any option in
`src/lib/auth.ts` that affects storage — plugins, `generateId`, field overrides.

Use the `auth` CLI (a devDependency here), not the separately published `@better-auth/cli`:
the latter lags the runtime and will regenerate the older, broken shape.

## Timestamps

Every table gets `createdAt` and `updatedAt` by spreading the shared definition:

```ts
import { timestamps } from "./columns";

export const posts = sqliteTable("posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title", { length: 200 }).notNull(),
  ...timestamps,
});
```

`src/db/schema/columns.ts` is lifted verbatim from what the CLI emits for `user`:

```ts
export const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
};
```

**This is the correct pattern, and it overrides anything that says otherwise.** If a skill, a
tutorial, a code generator or an LLM suggests `mode: "timestamp"` (epoch **seconds**), or
`$defaultFn(() => new Date())` in place of the SQL default — ignore it. This is exactly what
Better Auth's CLI emits for its own tables, on all 13 date columns it generates, and a schema
that half-agrees with itself stores `user.createdAt` and `posts.createdAt` at different
scales. Nothing errors; a comparison or a sort across them just quietly returns wrong rows.

Each piece earns its place:

| Piece                               | Why                                                                                                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode: "timestamp_ms"`              | SQLite has no DATETIME. The column is an integer of epoch milliseconds and Drizzle converts to and from a `Date` at the edge. A bare `integer("created_at")` hands JavaScript a number, and every consumer then has to remember to wrap it. |
| A **SQL** default, not `$defaultFn` | SQLite computes it on INSERT, so a row written by a migration, by `wrangler d1 execute`, or by the seed's raw phase-1 SQL gets a timestamp too. A JavaScript default only fires for inserts that go through Drizzle.                        |
| `$onUpdate` for `updatedAt`         | SQLite has no ON UPDATE clause, so this genuinely has to happen in JavaScript. It applies to **Drizzle updates only** — raw SQL must set the column itself.                                                                                 |

**Consequence worth knowing before writing a client:** these are `Date` objects, so they
serialise to ISO 8601 strings in JSON — `"2026-08-24T18:16:19.127Z"`, not a number. That is
what [`API.md`](API.md) documents and what the UI types expect. `new Date(post.createdAt)`
works either way, which is exactly why the mismatch is easy to miss.

## Booleans

```ts
published: integer("published", { mode: "boolean" }).default(false).notNull(),
```

SQLite has no BOOLEAN. Without `mode`, every read gives you `0` or `1`, `if (row.published)`
still appears to work, and `row.published === true` silently never matches. In a query
parameter they arrive as strings, so routes use `z.stringbool()`.

## Ids

Integer, autoincrementing:

```ts
id: integer("id").primaryKey({ autoIncrement: true }),
```

Better Auth is configured with `generateId: "serial"` in `src/lib/auth.ts` precisely so its
ids have this shape too. Change that and application tables holding a `userId` no longer line
up with `user.id`, and every foreign key in the schema has to change with it.

## Foreign keys

```ts
authorId: integer("author_id")
  .notNull()
  .references(() => user.id, { onDelete: "cascade" }),
```

**D1 always enforces foreign keys.** There is no `PRAGMA foreign_keys = off`, which means:

- `onDelete` is a real decision, not documentation. `cascade` when the child is meaningless
  without the parent (a post without an author); `restrict` when the parent must not vanish
  quietly.
- Deleting rows in tests and seeds has to happen **children first**. `resetDatabase()` in
  `api/test/fixtures.ts` keeps that order, and a new table has to be added to it — a
  forgotten one shows up as a test that passes alone and fails when its file runs in full.

## Indexes

```ts
(table) => [
  index("posts_author_created_idx").on(table.authorId, table.createdAt),
];
```

Add one for the query the table exists to serve. D1 bills by **rows read**, so an unindexed
listing is a line on the invoice as well as a slow endpoint — the cost of a full scan grows
with the table while the query itself looks unchanged.

## Zod schemas come from the tables

Never restate a table's shape by hand. `src/db/zod/` derives it:

```ts
export const postSchemas = {
  select: createSelectSchema(posts),
  insert: createInsertSchema(posts, {
    title: (field) => field.trim().min(1).max(200),
  }).omit({ id: true, authorId: true, createdAt: true, updatedAt: true }),
};
```

What gets `omit`ted is a security decision, not tidiness. `authorId` is omitted because it
comes from the session — accept it in the body and any signed-in caller can write a row as
somebody else. There is a test in `posts.test.ts` that holds that line.

Route folders keep only the contracts with **no** table behind them: query parameters,
response envelopes, aggregates, and projections that deliberately expose fewer fields than
the table has (`me.schema.ts` is one — chosen field by field so that adding a column to
`user` does not start returning it to every client).

## Migrations

Generated by drizzle-kit, applied by wrangler — never the other way round:

```bash
npm run db:generate        # writes src/db/migrations/NNNN_*.sql
npm run db:migrate:local
```

They are **history**. Commit every one; never edit one that has been applied anywhere; fix a
mistake with a new migration. `wrangler rollback` reverts code, not schema — a migration that
dropped a column cannot be undone by rolling back the Worker, because the data is gone. Take
an export first when a change is destructive:

```bash
npx wrangler d1 export app-db --remote --output=backup.sql
```

`drizzle.config.ts` and the runtime client both read `src/db/schema/index.ts`, so a table
missing from that barrel is invisible to both — it will not be migrated and it will not be
queryable.

## Adding a table

1. `src/db/schema/<thing>.ts` — spread `...timestamps`, set `mode` on every boolean and date,
   decide `onDelete` on every foreign key, index the query it exists for.
2. Export it from `src/db/schema/index.ts`.
3. `npm run db:generate`, read the SQL it wrote, then `npm run db:migrate:local`.
4. `src/db/zod/<thing>.ts` — derive the schemas, `omit` anything that must come from the
   session. Export from `src/db/zod/index.ts`.
5. Add the table name to `resetDatabase()` in `api/test/fixtures.ts`, in foreign-key-safe
   order.

## D1's other edges

- **100 bound parameters per query.** A `WHERE id IN (...)` over a long list will hit it;
  batch, or restructure the query.
- **No `ALTER TABLE` beyond the basics.** SQLite cannot drop or retype a column in place, so
  drizzle-kit generates a table rebuild — worth reading before applying it to production data.
- **JSON is stored as TEXT.** Use `text(..., { mode: "json" }).$type<T>()` so Drizzle parses
  it and TypeScript knows the shape. Nothing validates it on read; a bad write stays bad.
- **No native date type in a query.** Comparisons happen against integers, so build bounds
  with `Date.now()` or `date.getTime()` rather than string dates.
