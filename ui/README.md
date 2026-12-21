# UI — Vite + React SPA

A React 19 single-page app, deployed to Cloudflare Workers as static assets — no Worker
script runs, so no Worker time is billed.

## Setup

```bash
npm install
npm run dev            # http://localhost:5173
```

`VITE_API_BASE` defaults to `http://localhost:8787`, so no `.env` is needed to start. Copy
`.env.example` to `.env` if the API runs anywhere else.

The API has to be running: `cd ../api && npm run dev`.

## Layout

```
main.tsx               entry point and routes
globals.css            the whole stylesheet — tokens for light and dark
index.html             the shell Vite builds around
lib/
  api.ts               every call to the API goes through here
  session.ts           the stored session; the localStorage decision is documented here
  use-session.ts       the session as a React hook
  toast.ts             transient messages, raisable from non-React code
components/
  AppShell.tsx         header, nav, sign-out
  RequireAuth.tsx      route guard (routing, not security)
  Toaster.tsx          renders what toast() raises
routes/
  Login.tsx            sign in
  Posts.tsx            the reference screen: list, create, publish, delete
```

## Talking to the API

**There is no dev proxy.** The browser calls the API Worker directly at `VITE_API_BASE`, in
development and production alike, so both exercise the same network path and the same CORS
check. A wrong `CORS_ORIGIN` then fails on your machine rather than after a deploy, where it
looks exactly like an unreachable server and leaves nothing in the logs.

**In development** that is `http://localhost:8787` by default. **In production** the build
points at the API Worker's origin:

```bash
VITE_API_BASE=https://app-api.<subdomain>.workers.dev npm run build
npx wrangler deploy
```

`VITE_API_BASE` is inlined at **build** time. Setting it in the dashboard afterwards does
nothing. Absolute origin, no trailing slash — `lib/api.ts` builds requests as `BASE + path`,
so a trailing slash gives `//posts` and every route 404s.

Then the API must name this app's origin in its `CORS_ORIGIN` and be redeployed. Miss that
and sign-in fails with what looks like an unreachable server; see
[../DEPLOYMENT.md](../DEPLOYMENT.md) § 5.

## `lib/api.ts`

One function for every request. It handles what a component should not repeat:

```ts
const page = await api<PostPage>("/posts?limit=50");
await api("/posts", { method: "POST", body: JSON.stringify({ title, body }) });
await api(`/posts/${id}`, { method: "DELETE" });   // 204 → resolves undefined
```

- Attaches the bearer token and `Content-Type` automatically.
- Aborts after 15 s, so an unreachable server surfaces as an error rather than a spinner
  that never resolves.
- Turns a failure into a sentence: the server's own `message`, or the field-level Zod issues
  from a 422, or the plain meaning of the status code.
- Toasts errors for mutations and stays quiet on GETs — a failed user action should be
  visible; a background poll should not spam. Override per call with `silent`.
- On 401, clears the session so the app returns to sign-in instead of looping on a dead
  token.
- Throws `ApiError` with `status` and `body` when a caller wants to handle it itself.

## Auth

`signIn()` posts to Better Auth, reads the token from the `set-auth-token` **response
header**, fetches `/me` for the profile, and stores both. The header is only readable
cross-origin because the API lists it in CORS `exposeHeaders`.

The session lives in `localStorage`, not a cookie — the UI and the API are separate origins,
so a same-site cookie would never be sent. `lib/session.ts` documents the trade-off and what
changes if you ever merge the two into one Worker.

`RequireAuth` is **routing convenience, not security**. The bundle is public and anyone can
edit localStorage; what protects data is `requireAuth()` on the API.

## Styling

Plain CSS with custom properties in `globals.css` — no Tailwind, no CSS-in-JS. Not because
either is wrong, but because a starter should not make that choice for you. Every colour is
a token, so swapping in a design system means replacing one file rather than unpicking class
names from components.

Light and dark are both defined, via `prefers-color-scheme`. `<meta name="color-scheme">` in
`index.html` is what makes form controls and scrollbars follow.

## Checks

```bash
npm run lint           # ESLint — also the formatter; there is no Prettier here
npm run lint:fix
npm run typecheck
npm run build          # typechecks, then bundles
```

`eslint.config.ts` uses `@antfu/eslint-config`, same as `api/`, and carries only the rules
that differ from his defaults — each with the reason next to it. The two packages lint
independently: separate configs, separate `node_modules`, separate `npm run lint`. They agree
on style by convention, not by sharing a file.

The one deliberate divergence is filenames. `api/` is strictly kebab-case, because its route
pattern depends on predictable `posts.routes.ts` names; here both kebab and Pascal are
allowed, so `components/AppShell.tsx` and `lib/use-session.ts` are each idiomatic.

## Extending it

- **A new page**: a component in `routes/`, plus a `<Route>` in `main.tsx` wrapped in
  `RequireAuth` if it needs a session.
- **A new API call**: `api<T>("/path")`. Write the `T` to match
  [`../docs/API.md`](../docs/API.md) — there is no code generation here, so that document is
  the contract.
- **End-to-end types instead**: the API exports `AppRouteType` for Hono's RPC client. That
  replaces the hand-written types with ones checked against the routes themselves.
