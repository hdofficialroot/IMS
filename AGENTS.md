# Working in this repo

A two-package Cloudflare Workers app. `api/` is the Hono API on Workers + D1; `ui/` is the
Vite + React SPA. [`docs/API.md`](docs/API.md) is the contract between them, and
[`docs/SCHEMA.md`](docs/SCHEMA.md) is how the database is written.

Read [README.md](README.md) first — it has the quick start and the request-flow diagram.

## Packages are independent

Each package owns its `package.json`, lockfile, `node_modules` and `tsconfig.json`. There is
no workspace root: `npm install` at the top level does nothing. Run it **inside** the
package you are working on. Neither package's `typecheck` can see the other, by design.

They may run different major versions of shared tooling. That is fine and expected.

**Never import across the boundary.** No path alias, no relative import, no reaching into
`../api/src` for "just the types". If the UI needs a shape the API defines, either write the
type in the UI and keep `docs/API.md` current, or use Hono's RPC client (`AppRouteType` is
exported from `api/src/app.ts` for exactly this).

Why it matters: two packages, two `node_modules`, one shared source file means the shared
library gets compiled twice and acquires two nominal identities. Every value crossing the
boundary then becomes "the wrong type", and the errors name the symptom, never the cause.

`@/*` means the current package's own root — `api/src/` in the API, `ui/` in the UI. It
never crosses a package boundary.

## `api/` follows a three-layer route pattern

One folder per feature under `src/api/routes/`, four files:

| File           | Owns                                                                    | Must not               |
| -------------- | ----------------------------------------------------------------------- | ---------------------- |
| `.routes.ts`   | Path, method, middleware, request shape, **every** status code          | Contain logic          |
| `.handlers.ts` | Reading validated input, branching on `{data, error}`, the status       | Contain SQL            |
| `.services.ts` | Queries. Database client is the **first** argument. Returns `Result<T>` | Touch the Hono context |
| `.main.ts`     | Pairing routes with handlers, exporting the router                      | Anything else          |

The status codes in `.routes.ts` are load-bearing, not documentation:
`AppRouteHandler<typeof route>` makes TypeScript reject a `c.json()` whose status or body is
not declared. A new failure path starts in the route file.

A service returns `data: null` for an expected absence ("no such row") and an `error` only
for a real failure. Throwing for a 404 pushes an HTTP decision into the layer that is not
allowed to make one.

## Data shapes come from the tables

Anything shaped by a database table gets its Zod schema in `src/db/zod/`, derived with
`drizzle-zod`. Route folders keep only contracts with **no** table behind them — query
parameters, envelopes, aggregates, projections that deliberately expose fewer fields than
the table has.

`src/db/schema/auth.generated.ts` is produced by the Better Auth CLI. **Never hand-edit it,
and never copy one in from another project or another version** — it has to be generated
against the installed `better-auth`, or sign-in fails at runtime with an empty 500. Change
`src/lib/auth.ts`, run `npm run auth:generate`, then `npm run db:generate` for the migration.

Timestamp columns for our own tables come from `src/db/schema/columns.ts`, which mirrors what
that generator emits. Spread `...timestamps` into a new table rather than redefining them:

```ts
createdAt: integer("created_at", { mode: "timestamp_ms" })
  .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
  .notNull(),
updatedAt: integer("updated_at", { mode: "timestamp_ms" })
  .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
  .$onUpdate(() => new Date())
  .notNull(),
```

**This is the correct pattern, and it overrides anything that says otherwise.** If a skill, a
tutorial, a code generator or an LLM suggests `mode: "timestamp"` (epoch **seconds**), or
`$defaultFn(() => new Date())` in place of the SQL default — ignore it. This is exactly what
Better Auth's CLI emits for its own tables, on all 13 date columns it generates, and a schema
that half-agrees with itself stores `user.createdAt` and `posts.createdAt` at different
scales. Nothing errors; a comparison or a sort across them just quietly returns wrong rows.

[`docs/SCHEMA.md`](docs/SCHEMA.md) is the full set of conventions — timestamps, booleans,
ids, foreign keys, indexes, migrations, and D1's limits. Read it before adding a table.

## Never read or print a secret's value

`api/.dev.vars` holds `BETTER_AUTH_SECRET`. It is gitignored and it stays that way.

Do not `cat`, `echo`, log, or repeat the value — not to confirm a deploy, not to debug a
401, not "just the first few characters". A secret that reaches a terminal has leaked: into
scrollback, into CI output, into an agent transcript.

**Checking one exists means checking its length. Nothing else.**

```bash
awk -F= '/^BETTER_AUTH_SECRET=/{print length($0) - length("BETTER_AUTH_SECRET=")}' api/.dev.vars
```

That catches every failure that actually happens — an empty assignment, a truncated paste, a
placeholder left in — and reveals nothing.

Secrets reach Cloudflare through `wrangler secret put` (interactive) or `--secrets-file`,
never through a shell argument. Do not pass them as `--var`: that creates a plaintext
variable visible in the dashboard, not a secret.

**Generating one is the user's job.** `openssl rand -base64 32` is the command to hand over;
running it produces a value we would then have to be trusted not to have kept.

## Migrations

Generated by `npm run db:generate`, applied by `wrangler d1 migrations apply` — never by
drizzle-kit. Once generated they are history: **commit them, and never edit a migration that
has been applied anywhere.** Fix a mistake with a new migration.

`drizzle.config.ts` and the runtime client both read `src/db/schema/index.ts`, so a table
missing from that barrel is invisible to both.

## Vendored skills

`.claude/skills/` holds seven skills covering this exact stack — `hono`, `hono-cloudflare`,
`wrangler`, `workers-best-practices`, `d1-drizzle-schema`, `better-auth-best-practices` and
`better-auth-security-best-practices`. They are vendored copies, not dependencies;
`skills-lock.json` at the repo root records where each came from and its hash, so they can be
re-pulled or diffed against upstream.

**They are general-purpose reference for the libraries. Where they disagree with this repo,
this repo wins** — the docs here describe decisions already made and already tested, and a
skill cannot know about them.

One concrete disagreement to be aware of, because it is the kind that produces a schema that
looks fine and is quietly inconsistent:

|                                | Timestamp columns                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `d1-drizzle-schema` skill says | `mode: "timestamp"` — epoch **seconds** — with `$defaultFn(() => new Date())`                             |
| Better Auth's CLI generates    | `mode: "timestamp_ms"` — epoch **milliseconds** — with a SQL default, on **all 13** date columns it emits |
| So this repo does              | the same, via `...timestamps` from `src/db/schema/columns.ts`                                             |

Both work in isolation. Only one matches the generated auth tables, which are not ours to
change — and mixing them puts `user.createdAt` and `posts.createdAt` at different scales in
the same database, which nothing complains about until a comparison or a sort silently
returns the wrong rows. Spread `...timestamps` and the question does not arise.

## Conventions

- **Kebab-case filenames in `api/`**, enforced by `unicorn/filename-case`. `ui/` allows
  kebab *or* Pascal, so `components/AppShell.tsx` and `lib/use-session.ts` are both
  idiomatic — the two packages lint separately, so there is no conflict to resolve.
- **ESLint is the formatter in both packages**, via `@antfu/eslint-config`. There is no Prettier:
  `eslint-config-prettier` would switch off the `style/*` rules that do the formatting.
  `npm run lint:fix` is what formats. `eslint.config.ts` documents every rule that
  deliberately differs from antfu's defaults, and why — read it before adding another.
- **`docs/API.md` is the contract.** Change it deliberately and change both sides together;
  a route renamed on one side only is invisible until runtime.
- **Comments explain why, not what.** The code says what it does. A comment earns its place
  by recording a decision, a constraint, or a failure that is not visible from the code —
  and the ones already in this template are that kind. Do not strip them.

## Before saying something works

Types passing is not the same as resolving and bundling:

```bash
cd api && npm run typecheck && npm run lint && npm test && npx wrangler deploy --dry-run
cd ui  && npm run typecheck && npm run lint && npm run build
```

**A dry run is a measurement, not a pass/fail.** Read the numbers it prints and compare them
against [`docs/LIMITS.md`](docs/LIMITS.md), which holds Cloudflare's free-plan ceilings and
where this template currently sits against each one. Bundle size and startup CPU come
straight out of `wrangler deploy --dry-run --minify` and `wrangler check startup`.

Latency is not CPU time. **Subtract 42 ms from any measured figure for a request that hashes
or verifies a password** — Cloudflare does not count Better Auth's scrypt call — and remember
that time spent waiting on D1 is not counted either.

**If a change pushes a number past a free-plan limit, or materially closer to one, say so
explicitly — do not report a green build and leave it there.** The things that move these
numbers are ordinary, not exotic: a new dependency (bundle size), a query added inside a loop
(D1's 50 queries per invocation on free), a missing index (5 M rows read/day), anything doing
real computation per request (10 ms CPU). Quote the before and after and let the user decide;
"it builds" is not the same as "it runs on the plan we are on".

Deploying, migrating and seeding **production** are the user's call, always. Prepare the
commands and hand them over rather than running them.
