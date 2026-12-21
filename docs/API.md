# API contract

The agreement between [`api/`](../api) and [`ui/`](../ui). Neither imports from the other,
so this file is what keeps them in step — change a route and change this in the same commit.

The generated, always-accurate version is at `/openapi.json`, rendered at `/docs`. This
document is the human summary: what exists, who may call it, and what the UI depends on.

**Base URL** — `http://localhost:8787` locally, or the deployed Worker's origin. The UI
calls it directly in both, with no dev proxy, so CORS applies in development exactly as it
does in production. Paths below carry no prefix; only Better Auth's routes sit under
`/api/auth`.

## Authentication

Sign in, read the token out of the **response header**, send it on every later request.

```http
POST /api/auth/sign-in/username
Content-Type: application/json

{ "username": "admin", "password": "admin12345" }
```

```http
200 OK
set-auth-token: eyJhbGciOi...
```

```http
GET /posts
Authorization: Bearer eyJhbGciOi...
```

The token is in a header rather than the body because that is where Better Auth puts it. A
browser cannot read a response header cross-origin unless the server lists it in
`Access-Control-Expose-Headers` — the API does, in `create-application.ts`. Remove that line
and sign-in returns 200 with no usable token.

`POST /api/auth/sign-in/email` works identically with `{ email, password }`.

Sign-in is **rate limited** (Better Auth's default, stored in D1). A burst returns 429; the
UI surfaces that as "too many attempts" rather than as a credentials error.

### Routes Better Auth owns

Everything under `/api/auth/*` — sign-up, sign-in, sign-out, session, password change, and
the admin plugin's user management. They are mounted as a catch-all handler and are **not**
in `/openapi.json`. They have their own reference:

| Path                                     | What                          |
| ---------------------------------------- | ----------------------------- |
| `GET /api/auth/reference`                | Scalar UI for the auth routes |
| `GET /api/auth/open-api/generate-schema` | The raw document behind it    |

## Conventions

|                       |                                                                                                                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Content type**      | `application/json` in and out, except `204`, which has no body.                                                                                                                                                |
| **Errors**            | `{ "message": "..." }` from our handlers.                                                                                                                                                                      |
| **Validation errors** | `422` with `{ "error": { "issues": [...] } }` — Zod's issue list, so the UI can name the offending field.                                                                                                      |
| **Ids**               | Integers. Better Auth is configured with `generateId: "serial"` so account ids and application ids share one shape.                                                                                            |
| **Timestamps**        | ISO 8601 strings — `"2026-08-24T18:16:19.127Z"`. Stored as integer epoch ms in D1; Drizzle's `mode: "timestamp_ms"` hands back a `Date`, which serialises this way. `new Date(post.createdAt)` in the browser. |
| **Booleans**          | Real JSON booleans. D1 stores them as 0/1; Drizzle's `mode: "boolean"` converts at the edge.                                                                                                                   |
| **Query booleans**    | `?published=true` — strings, coerced by `z.stringbool()`.                                                                                                                                                      |

## Endpoints

### Public

| Method | Path            | Returns                                                   |
| ------ | --------------- | --------------------------------------------------------- |
| `GET`  | `/`             | `{ name, version, description, docs: { openapi, ui } }`   |
| `GET`  | `/health`       | `{ ok, db: "up" \| "down" }` — 503 when D1 is unreachable |
| `GET`  | `/openapi.json` | The OpenAPI 3.0 document                                  |
| `GET`  | `/docs`         | Scalar reference UI                                       |

`/health` runs a real `SELECT 1`. It distinguishes "the Worker is up" from "the Worker is up
and can reach its database", which is the only distinction worth monitoring.

### Signed in

| Method   | Path          | Notes                                                  | Statuses                     |
| -------- | ------------- | ------------------------------------------------------ | ---------------------------- |
| `GET`    | `/me`         | The live account row, re-read every request            | 200, 401                     |
| `GET`    | `/posts`      | Newest first. `?limit=1..100&offset=&mine=&published=` | 200, 401, 422, 500           |
| `POST`   | `/posts`      | Author comes from the session, never the body          | 201, 401, 422, 500           |
| `GET`    | `/posts/{id}` |                                                        | 200, 401, 404, 422, 500      |
| `PATCH`  | `/posts/{id}` | Author only. Send just the changed fields              | 200, 401, 403, 404, 422, 500 |
| `DELETE` | `/posts/{id}` | Author only. No body                                   | 204, 401, 403, 404, 422, 500 |

`GET /me` returns 401 not only for a missing or invalid token but also for a valid session
whose account has since been deleted — the middleware reads the user row rather than
trusting the token, so a deletion takes effect on the very next request.

`PATCH` and `DELETE` return **404 for a post that does not exist and 403 for one that
belongs to someone else**. Collapsing both into 404 would hide a real distinction the client
can act on; that is why the handlers read before they write.

#### Shapes

```jsonc
// Post
{
  "id": 1,
  "title": "Welcome",
  "body": "…",
  "published": true,
  "authorId": 1,
  "createdAt": "2026-08-24T18:16:19.127Z",
  "updatedAt": "2026-08-24T18:16:19.127Z"
}

// GET /posts
{ "items": [/* Post */], "total": 42, "limit": 20, "offset": 0 }
```

`total` is the count matching the filter, ignoring paging — so the UI can render
"showing 1–20 of 42" without a second request.

`POST /posts` and `PATCH /posts/{id}` accept `{ title, body, published? }` only. `authorId`,
`id` and the timestamps are omitted from the insert schema on purpose: accepting `authorId`
would let any signed-in caller publish as somebody else, and there is a test that holds that
line.

## Changing this contract

1. Change `api/src/api/routes/<feature>/<feature>.routes.ts` — including the status list.
2. Update the handler; TypeScript will refuse anything the route did not declare.
3. Update the test file next to it.
4. Update this document.
5. Update the UI type in `ui/routes/` or `ui/lib/`.

Steps 4 and 5 are the ones that get skipped, and a route renamed on one side only is
invisible until a user hits it.
