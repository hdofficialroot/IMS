# Cloudflare Workers starter — Hono + Better Auth + D1 + React

A two-package starter for a small production app on Cloudflare's free tier: a typed,
self-documenting API and a React SPA that talks to it.

[`docs/LIMITS.md`](docs/LIMITS.md) is the budget every change gets measured against.

| Folder                               | What it is                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------------- |
| [`api/`](api/)                       | Hono + Zod + OpenAPI on Cloudflare Workers, Drizzle ORM over D1, Better Auth |
| [`ui/`](ui/)                         | Vite + React 19 SPA, deployed as static assets on Workers                    |
| [`docs/API.md`](docs/API.md)         | The contract between them                                                    |
| [`docs/SCHEMA.md`](docs/SCHEMA.md)   | Database conventions — timestamps, booleans, keys, migrations                |
| [`docs/LIMITS.md`](docs/LIMITS.md)   | Cloudflare free-plan ceilings, and where this sits against them              |
| [`.claude/skills/`](.claude/skills/) | Vendored agent skills for this stack — see AGENTS.md                         |

Everything runs locally with **no Cloudflare account** — D1 is simulated by miniflare, and
the test suite runs inside the real Workers runtime against a real local database.

## What you get

- **Routes that cannot lie.** Every endpoint declares its request shape and _every_ status
  code it can return. TypeScript rejects a handler that returns anything else, and the same
  declaration generates the OpenAPI document and an interactive [Scalar](https://scalar.com)
  reference at `/docs`.
- **Auth that works cross-origin.** Better Auth with email _and_ username sign-in, bearer
  tokens, role support, and rate limiting stored in D1 rather than in an isolate's memory.
- **One source of truth for data.** Drizzle schema → migrations → Zod request/response
  shapes, all derived. Rename a column and the build breaks where it should.
- **Tests that run the real thing.** Vitest inside `workerd`, per-file isolated D1,
  migrations applied automatically. No mocks of the framework, the database, or the guards.
- **A UI that handles the boring parts.** Token storage, timeouts, 401 sign-out, readable
  error messages, toasts, protected routes, light/dark.

## Quick start

Requires **Node 22+**. The two packages are independent — each has its own `package.json`,
lockfile and `node_modules`. There is no workspace root; `npm install` at the top level does
nothing.

```bash
# 1. The API
cd api
npm install
cp .dev.vars.example .dev.vars        # then set BETTER_AUTH_SECRET
npm run setup                         # wrangler types + generate migrations + apply them
npm run dev                           # http://localhost:8787
```

`npm run setup` is not optional on a fresh clone. It generates `worker-configuration.d.ts`
— gitignored, and without it `typecheck` fails on `Cloudflare.Env` — regenerates the
migrations from the Drizzle schema (a no-op until you change a table), and applies them to
the local database.

Generate a secret for `.dev.vars` with:

```bash
openssl rand -base64 32
```

Then, in a second terminal:

```bash
cd api && npm run db:seed:local       # needs `npm run dev` running — phase 2 is over HTTP

# 2. The UI
cd ui
npm install
npm run dev                           # http://localhost:5173
```

Sign in as **`admin` / `admin12345`** (from [`api/scripts/seed.ts`](api/scripts/seed.ts) —
development credentials, never seed them anywhere reachable).

Worth opening straight away:

| URL                                      | What it is                                      |
| ---------------------------------------- | ----------------------------------------------- |
| http://localhost:8787/docs               | Interactive API reference (Scalar)              |
| http://localhost:8787/api/auth/reference | Better Auth's own routes, separately documented |
| http://localhost:8787/health             | Liveness plus a real database round-trip        |
| http://localhost:5173                    | The app                                         |

## Making it yours

The template ships with placeholder names in five places. Change them before the first
deploy — a Worker's name is part of its hostname, and renaming afterwards creates a second
Worker rather than renaming the first.

| Placeholder | Where                                                                               |
| ----------- | ----------------------------------------------------------------------------------- |
| `app-api`   | `api/package.json` (name), `api/wrangler.jsonc` (name)                              |
| `app-ui`    | `ui/package.json` (name), `ui/wrangler.jsonc` (name)                                |
| `app-db`    | `api/wrangler.jsonc` (`database_name`) and the `db:*` scripts in `api/package.json` |
| `App API`   | `api/src/config/app-metadata.ts` — the title on the docs page                       |
| `app.local` | `AUTH_EMAIL_DOMAIN` in `api/.dev.vars.example` and `api/wrangler.jsonc`             |

Then delete the example domain. `posts` exists to demonstrate the full path from table to
tested route; it is not load-bearing. Removing it means deleting
`api/src/db/schema/posts.ts`, `api/src/db/zod/posts.ts`, `api/src/api/routes/posts/`, the
export lines in the two `index.ts` barrels, the `postsRouter` line in `api/src/app.ts`,
`ui/routes/Posts.tsx`, and the `posts` entry in `resetDatabase` in `api/test/fixtures.ts`.

## How a request flows

```
Browser
  │  fetch, with Authorization: Bearer <token>       ui/lib/api.ts
  ▼
Worker (api/src/app.ts)
  │  cors → secureHeaders → requestId → logger → db → auth      create-application.ts
  │
  ├─ /api/auth/*  ─────────────────────────►  Better Auth owns this entirely
  │
  └─ everything else
       │  requireAuth()          resolves the session, loads the live user row
       ▼
     .routes    declares path, method, request shape, every status code
       │
       ▼
     .handlers  reads validated input, branches on { data, error }, picks the status
       │
       ▼
     .services  takes the db client first, returns Result<T>, never touches HTTP
       │
       ▼
     D1 (SQLite) via Drizzle
```

## Adding a feature

Five files, in this order. `api/README.md` walks through it with code.

1. **Table** — `api/src/db/schema/<thing>.ts`, then re-export it from `schema/index.ts`
   and run `npm run db:generate` to produce the migration.
2. **Shapes** — `api/src/db/zod/<thing>.ts`, derived from the table with `drizzle-zod`.
3. **Service** — `<thing>.services.ts`. Database client first, `Result<T>` back.
4. **Contract** — `<thing>.routes.ts`. Every status code goes here or the handler cannot
   return it.
5. **Handler + wiring** — `<thing>.handlers.ts` and `<thing>.main.ts`, then one line in
   `api/src/app.ts`.

Then a test file next to them, and a line in [`docs/API.md`](docs/API.md).

## Checks

```bash
cd api && npm run typecheck && npm run lint && npm test && npx wrangler deploy --dry-run
cd ui  && npm run typecheck && npm run lint && npm run build
```

Typechecking is not the same as resolving and bundling: a module can satisfy the type
checker and still fail to build for `workerd`. The dry-run deploy is the cheap proof.

## Deploying

See [DEPLOYMENT.md](DEPLOYMENT.md). The short version: create the D1 database, put the
secret in with `wrangler secret put`, replace the two `__SET_ME__` placeholders in
`api/wrangler.jsonc`, deploy the API, then deploy the UI with `VITE_API_BASE` pointing at
it — and add the UI's origin to the API's `CORS_ORIGIN`.

## Design decisions worth knowing

**Bearer tokens, not cookies.** The UI and the API are separate origins in production, so a
same-site cookie is never sent. The token comes back in the `set-auth-token` response
header, which the API explicitly exposes via CORS — remove that line and sign-in appears to
succeed while the client ends up with nothing. The cost is that the token lives in
localStorage, reachable by any XSS. Merge the two into one Worker and this whole trade-off
disappears; the code comments mark where.

**Two API references.** `/docs` covers the routes declared with `createRoute`.
`/api/auth/reference` covers the routes Better Auth owns — our spec cannot describe them
because they are mounted as a catch-all handler, so without Better Auth's `openAPI` plugin
the entire auth surface would be undocumented.

**Migrations are committed, and are history.** `0000_*` creates the Better Auth tables and
`posts`. Change a table, run `npm run db:generate`, and commit the migration it writes —
never edit one that has been applied anywhere, and never regenerate the set from scratch
once anything is deployed. If you delete the `posts` example, the next `db:generate`
produces a migration that drops it, which is correct.

**No shared package between `api/` and `ui/`.** They are separate npm projects with separate
`node_modules`, and the API's types are not importable from the UI. That is deliberate:
sharing a source file across two packages that each bundle their own copy of a library gives
that library two nominal identities, and the resulting type errors name everything except
the real cause. If you want end-to-end types, use Hono's RPC client — `AppRouteType` is
already exported from `api/src/app.ts` for it.

**Better Auth owns its own tables, and the CLI writes them.** `auth.generated.ts` is never
hand-written and never copied from another project — `npm run auth:generate` reads
`src/lib/auth.ts` and emits the schema for the Better Auth version actually installed. Those
tables change between versions (1.7 added a required `account.issuer`, uniquely indexed with
`account_id`), and a stale schema fails at runtime rather than at build time: every sign-in
returns a 500 with an empty body. Use the `auth` CLI, which ships alongside the runtime —
the separately published `@better-auth/cli` lags it and generates the older shape.

**The generated schema also sets the conventions for our tables.** `src/db/schema/columns.ts`
lifts the `createdAt` / `updatedAt` definitions straight out of it, and every table spreads
them in — so there is one way this schema stores time, not Better Auth's way plus ours:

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

[`docs/SCHEMA.md`](docs/SCHEMA.md) explains why each line is what it is.

**D1 is SQLite, with sharper edges.** No native boolean or datetime (Drizzle's `mode` maps
them), foreign keys always enforced with no way to disable them, and a 100-parameter limit
per query — which a `WHERE id IN (...)` over a long list will hit. Billing is by rows read,
so an unindexed listing is a cost as well as a latency problem.
