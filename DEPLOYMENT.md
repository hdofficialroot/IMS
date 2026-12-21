# Deployment

Two Workers on one Cloudflare account: the API (a script, with a D1 binding) and the UI
(static assets, no script at all). Both fit in the free tier for a small app —
[`docs/LIMITS.md`](docs/LIMITS.md) has the numbers and the headroom.

The whole thing is roughly ten minutes, once. Do it in this order — the UI needs the API's
hostname, and the API needs the UI's.

## 0. Prerequisites

```bash
npx wrangler login
```

## 1. Create the database

```bash
cd api
npx wrangler d1 create app-db          # use your own name
```

It prints a `database_id`. Put it in `api/wrangler.jsonc` → `d1_databases[0].database_id`,
replacing the `__SET_ME__` placeholder, and make sure `database_name` matches the name you
just used — it also appears in the `db:*` scripts in `api/package.json`.

Local development ignores both values entirely; miniflare makes its own database.

## 2. Set the secret

```bash
openssl rand -base64 32                 # generate, then paste at the prompt
npx wrangler secret put BETTER_AUTH_SECRET
```

Never put this in `wrangler.jsonc`. That file is committed, and a `vars` entry is visible in
plaintext in the dashboard.

Rotating it later invalidates every existing session — everyone signs in again, which is the
point of rotating it.

## 3. Deploy the API

Pick the Worker's name now (`api/wrangler.jsonc` → `name`); it becomes part of the hostname
and changing it later creates a _second_ Worker rather than renaming this one.

```bash
cd api
npm run db:migrate:prod                # applies migrations to the remote D1
npm run deploy:cf
```

Wrangler prints the deployed URL, e.g. `https://app-api.<your-subdomain>.workers.dev`.

## 4. Deploy the UI

```bash
cd ui
VITE_API_BASE=https://app-api.<your-subdomain>.workers.dev npm run build
npx wrangler deploy
```

`VITE_API_BASE` is read at **build** time and inlined into the bundle — setting it in the
dashboard afterwards does nothing. Absolute origin, no trailing slash: `lib/api.ts` builds
requests as `BASE + path`, so a trailing slash produces `//posts` and every route 404s.

## 5. Close the loop — CORS

Back in `api/wrangler.jsonc` → `vars`, replace both `__SET_ME__` placeholders:

```jsonc
"CORS_ORIGIN":     "https://app-ui.<your-subdomain>.workers.dev,http://localhost:5173",
"BETTER_AUTH_URL": "https://app-api.<your-subdomain>.workers.dev",
```

Then redeploy the API: `cd api && npm run deploy:cf`.

`CORS_ORIGIN` takes **every** origin the UI is served from, comma-separated, with no
trailing slashes. It is also Better Auth's `trustedOrigins`, so a missing entry breaks
sign-in twice over.

> **This is the failure that wastes the most time.** Miss an origin and the API answers
> without `Access-Control-Allow-Origin`. The browser drops the response before any
> JavaScript sees it, and `fetch` rejects exactly as it does for a host that is down — so
> the app reports "can't reach the server" while the server is up, healthy, and logging a
> successful request. If you add a custom domain to the UI later, add it here and redeploy.

## 6. Seed the first account

The API has no self-service admin, and phase 1 of the seed is the only thing that can create
the first account.

```bash
cd api
BASE_URL=https://app-api.<your-subdomain>.workers.dev npm run db:seed:prod
```

⚠️ The seed's credentials are **development** credentials, and `db:seed:prod` starts by
deleting every row in `user`, `account`, `session` and `posts`. Read
[`api/scripts/seed.ts`](api/scripts/seed.ts) and change `ADMIN.password` before running it
against anything that matters — or create the first account by hand and skip this step.

## 7. Verify

```bash
API=https://app-api.<your-subdomain>.workers.dev

curl -s $API/health                     # {"ok":true,"db":"up"}

# Sign in and read the token out of the response header
TOKEN=$(curl -s -D- -o /dev/null -XPOST $API/api/auth/sign-in/username \
  -H 'content-type: application/json' \
  -d '{"username":"admin","password":"admin12345"}' \
  | grep -i '^set-auth-token:' | tr -d '\r' | awk '{print $2}')

curl -s -H "Authorization: Bearer $TOKEN" $API/me
```

Then open the UI and sign in. If sign-in fails in the browser but works with curl, it is
CORS — go back to step 5.

After a deploy, it is worth re-reading the bundle and startup numbers against
[`docs/LIMITS.md`](docs/LIMITS.md) — they only ever grow, and the ceilings are hard.

## Configuration reference

Local development and production read from **different files**, and locally the production
block is shadowed entirely. A wrong production value is therefore invisible until you
deploy.

|                   | Local (`wrangler dev`)   | Deployed                               |
| ----------------- | ------------------------ | -------------------------------------- |
| Non-secret config | `.dev.vars` (gitignored) | `vars` in `wrangler.jsonc` (committed) |
| Secrets           | `.dev.vars`              | `wrangler secret put NAME`             |

| Variable             | Where      | Change before deploying?                                  |
| -------------------- | ---------- | --------------------------------------------------------- |
| `NODE_ENV`           | `vars`     | No — `production`                                         |
| `LOG_LEVEL`          | `vars`     | No — `info`                                               |
| `AUTH_EMAIL_DOMAIN`  | `vars`     | Optional — derived emails, never receive mail             |
| `CORS_ORIGIN`        | `vars`     | **Yes** — UI origin(s); also Better Auth `trustedOrigins` |
| `BETTER_AUTH_URL`    | `vars`     | **Yes** — this Worker's own public origin                 |
| `BETTER_AUTH_SECRET` | **secret** | **Yes** — 32+ chars, via `wrangler secret put`            |

## Custom domains

Add the domain to the Worker in the Cloudflare dashboard (Workers → your Worker → Settings →
Domains & Routes). Then:

- New **UI** domain → add it to the API's `CORS_ORIGIN` and redeploy the API.
- New **API** domain → set `BETTER_AUTH_URL` to it, redeploy the API, and rebuild the UI
  with `VITE_API_BASE` pointing at it.

## Rolling back

```bash
npx wrangler deployments list
npx wrangler rollback [<version-id>]
```

Code rolls back instantly. **Migrations do not.** A deployment that dropped a column cannot
be undone by rolling back the code — the data is gone. Treat destructive migrations as
one-way and take a D1 export first:

```bash
npx wrangler d1 export app-db --remote --output=backup.sql
```

## Continuous deployment

All three workflows are **manual only** — nothing runs on a push or a pull request. Start one
from the Actions tab, or:

```bash
gh workflow run "api — checks"
gh workflow run "ui — checks"
gh workflow run deploy -f target=both -f migrate=false
```

[`deploy.yml`](.github/workflows/deploy.yml) needs one repository secret,
`CLOUDFLARE_API_TOKEN`, created from the "Edit Cloudflare Workers" template with D1 edit
permission on the account. Migrations are a separate opt-in input, so a routine code deploy
cannot alter the schema on its own.

To run the checks automatically instead, add a `pull_request:` trigger to the two check
workflows — but add it to **one** event only. Listing `push` and `pull_request` together runs
the whole suite twice for every commit on a branch with an open PR.
