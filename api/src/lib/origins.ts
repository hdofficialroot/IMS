/**
 * Parses a comma-separated origin list.
 *
 * The trailing-slash strip is the point of this function. A browser's `Origin` header is
 * always scheme + host + port with **no** path — `https://app.example.com`, never
 * `https://app.example.com/`. Hono's cors middleware and Better Auth's `trustedOrigins`
 * both compare that header as an exact string, so a configured value with a trailing slash
 * matches nothing: the API answers without `Access-Control-Allow-Origin` and the browser
 * blocks the response. That surfaces in the client as a generic network error with nothing
 * in the server logs, because from the server's side the request succeeded.
 *
 * Writing the URL with a trailing slash is the natural thing to do — it is what the address
 * bar shows and what "copy link" gives you — so this normalises rather than relying on
 * whoever edits `wrangler.jsonc` knowing the distinction.
 */
export function parseOrigins(value: string): string[] {
  return value
    .split(",")
    .map(origin => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}
