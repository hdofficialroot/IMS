# Free-plan budget

Cloudflare's **Free plan** is what this project is sized for, and the limits below are what a
change gets measured against. Paid numbers are in the table for reference only.

**The rule: a dry run is a measurement, not a pass/fail on "did it bundle". Compare the
numbers it prints against this page, and if a change moves one past a limit — or materially
closer to one — say so explicitly rather than reporting a green build.** Adding a dependency
(bundle size), adding a query inside a loop (queries per invocation), dropping an index (rows
read) and adding real per-request computation (CPU) are all ordinary changes that move these
numbers.

```bash
cd api
npx wrangler deploy --dry-run --minify    # bundle size, as deployed
npx wrangler check startup                # startup CPU profile
```

## Password hashing is not counted — subtract 42 ms

Cloudflare does not count Better Auth's scrypt call against Worker CPU time. **Subtract 42 ms
from any measured latency for a request that hashes or verifies a password — sign-in,
sign-up, password change — before comparing it against the CPU budget.**

Waiting on D1 is not counted either, for the same reason: CPU time measures execution, not
waiting. So of a measured sign-in:

```
~80 ms  measured wall-clock (wrangler dev)
 -42 ms  scrypt — not counted
 -  ...  D1 round-trips (rate limit, user, account, session insert) — not counted
 =       the remainder is what counts against CPU
```

Wall-clock latency and billed CPU are not the same number, and password hashing is the
biggest single place they diverge here. Reading a raw sign-in latency as if it were CPU time
is how you end up "fixing" a problem that does not exist.

## The limits

Fetched from Cloudflare's docs on 2026-08-25. They move; re-check before making a decision on
one.

| Limit                   | **Free (the budget)** | Paid (reference) | This template today       |
| ----------------------- | --------------------- | ---------------- | ------------------------- |
| Worker size (gzip)      | **3 MB**              | 10 MB            | 276.84 KiB minified — ~9% |
| Startup CPU time        | **1 s**               | 1 s              | 57.2 ms active — ~6%      |
| CPU per invocation      | **10 ms**             | 30 s (max 5 min) | See the subtraction above |
| Memory                  | 128 MB                | 128 MB           | not measured              |
| Subrequests per request | **50**                | 10,000           | 0 — nothing calls out     |
| Requests                | **100,000/day**       | unmetered        | —                         |
| Env vars per Worker     | 64                    | 128              | 5                         |
| Workers per account     | 100                   | 500              | 2                         |
| Static asset requests   | free, unlimited       | free, unlimited  | the whole UI Worker       |

D1, which this API depends on:

| Limit                         | **Free (the budget)** | Paid (reference) | Note                                                                                                     |
| ----------------------------- | --------------------- | ---------------- | -------------------------------------------------------------------------------------------------------- |
| Rows read                     | **5,000,000/day**     | 25 bn/month      | Billed by rows **scanned**, not returned — a missing index is a quota problem before it is a latency one |
| Rows written                  | **100,000/day**       | 50 M/month       |                                                                                                          |
| Storage                       | **5 GB**              | 1 TB             |                                                                                                          |
| Database size                 | **500 MB**            | 10 GB            |                                                                                                          |
| Databases per account         | **10**                | 50,000           |                                                                                                          |
| Queries per Worker invocation | **50**                | 1,000            | The one that catches people — see below                                                                  |
| Bound parameters per query    | **100**               | 100              | Same on both plans                                                                                       |
| Max row / BLOB size           | 2 MB                  | 2 MB             |                                                                                                          |
| Columns per table             | 100                   | 100              |                                                                                                          |

## What to watch as the app grows

**D1 queries per invocation (50).** `GET /posts` runs roughly four to five today: the session
lookup, the user row `requireAuth` re-reads, then the page and its count. Comfortable — but
the realistic way to breach 50 is an N+1 inside a list handler, where the count scales with
rows returned rather than with the code. A `limit` of 100 and one query per row is 100
queries and a hard failure. Load related rows with a join or a single `IN` query, watching the
100-parameter ceiling.

**Rows read (5 M/day).** D1 charges for rows scanned, so a missing index is a quota problem
long before it is a latency one. Every table in `api/src/db/schema/` should have an index for
the query it exists to serve — [`SCHEMA.md`](SCHEMA.md) covers this.

**Bound parameters (100).** The one ceiling the Paid plan does not raise. A `WHERE id IN (…)`
built from a page of results will hit it — batch, or restructure the query.

**Bundle size (3 MB gzip).** 277 KiB today, most of it Better Auth plus the Scalar docs page.
If a dependency moves this noticeably, check whether it is being pulled in at module scope
when only one route needs it. Dropping the `openAPI()` plugin and `registerScalarUI` is the
lever if it ever matters, at the cost of the interactive docs.

**Startup CPU (1 s).** 57 ms today. Grows with module-scope work — a large constant parsed at
import time, an eagerly compiled regex, a client constructed at module scope.

**Requests (100,000/day).** The UI is served as static assets, and those are free and
unlimited, so only API calls count. A client that polls is what turns a small user base into a
quota problem.
