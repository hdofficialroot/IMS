import type { Session } from "./session";
import { clearSession, getSession, saveSession } from "./session";
import { toast } from "./toast";

/**
 * The single place this app talks to the API.
 *
 * Everything a component would otherwise repeat lives here: the bearer token, JSON
 * encoding, a timeout, turning a failure into a message a person can read, and signing out
 * on a 401. A component calls `api<Post[]>("/posts")` and handles data.
 */

/**
 * `||`, not `??`. Vite inlines this at build time and CI passes it through as a string, so
 * an unset variable arrives as `""` rather than `undefined` — which `??` would let through.
 * `BASE = ""` would make every request relative, so the app would silently call its own
 * origin and a static host would answer 405.
 *
 * The fallback is the API's local dev origin, not a relative path: there is no dev proxy,
 * so the browser always talks to the API Worker directly. A production build MUST set this
 * — see .env.example.
 */
const BASE = import.meta.env.VITE_API_BASE || "http://localhost:8787";

const TIMEOUT_MS = 15_000;

/** Plain-English meaning per status, so a user sees why rather than a bare number. */
const STATUS_MESSAGE: Record<number, string> = {
  400: "Bad request — the server rejected the data sent.",
  401: "Not authorized — please sign in again.",
  403: "Forbidden — you don't have access to this.",
  404: "Not found — that item doesn't exist.",
  409: "Conflict — that already exists.",
  413: "Too large — the upload exceeds the size limit.",
  422: "Invalid data — please check the fields and try again.",
  429: "Too many requests — slow down and try again shortly.",
  500: "Server error — something broke on the API.",
  502: "Bad gateway — the API is unreachable or restarting.",
  503: "Service unavailable — the API is temporarily down.",
  504: "Timeout — the API took too long to respond.",
};

export function statusMessage(status: number): string {
  return STATUS_MESSAGE[status] ?? `Request failed (HTTP ${status}).`;
}

/**
 * Pulls a readable message out of an error body.
 *
 * Two shapes turn up: `{ message }` from our handlers, and `{ error: { issues: [...] } }`
 * from stoker's 422, which is where a Zod failure ends up. Showing "Invalid data" for the
 * latter when the server said exactly which field was wrong is a wasted round trip.
 */
function errorText(body: unknown): string {
  if (!body || typeof body !== "object")
    return "";

  const record = body as Record<string, unknown>;

  if (typeof record.message === "string")
    return record.message;

  const issues = (record.error as { issues?: { message?: string; path?: unknown[] }[] })
    ?.issues;

  if (Array.isArray(issues) && issues.length > 0) {
    return issues
      .map((issue) => {
        const field = Array.isArray(issue.path) ? issue.path.join(".") : "";
        return field ? `${field}: ${issue.message}` : (issue.message ?? "");
      })
      .filter(Boolean)
      .join("; ");
  }

  return "";
}

export type ApiOptions = RequestInit & {
  /**
   * Override the default toast behaviour: errors are shown for mutations (a user action
   * that visibly failed) and stay quiet for GETs (a background load that will be retried).
   */
  silent?: boolean;
};

/** A failed request. `status` is 0 when the request never reached the server. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** fetch that cannot hang forever — a dead server becomes an error, not a spinner. */
async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  }
  finally {
    clearTimeout(timer);
  }
}

export async function api<T = unknown>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const { silent, ...init } = options;
  const headers = new Headers(init.headers);

  const token = getSession()?.token;
  if (token)
    headers.set("Authorization", `Bearer ${token}`);

  const isFormData = init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const method = (init.method ?? "GET").toUpperCase();
  const showToast = silent === undefined ? method !== "GET" : !silent;

  const fail = (message: string, status: number, body: unknown = null): never => {
    if (showToast)
      toast(message, "error");
    throw new ApiError(message, status, body);
  };

  let response: Response;

  try {
    response = await fetchWithTimeout(BASE + path, { ...init, headers });
  }
  catch (cause) {
    const aborted = (cause as Error)?.name === "AbortError";
    return fail(
      aborted
        ? "Timed out — the server didn't respond."
        : `Can't reach the server at ${BASE}.`,
      0,
    );
  }

  // The token is expired, revoked, or the account is gone. Sign out rather than leave the
  // app in a state where every subsequent request fails the same way.
  if (response.status === 401) {
    clearSession();
    throw new ApiError("Session expired", 401);
  }

  if (response.status === 204)
    return undefined as T;

  const text = await response.text();
  let body: unknown = null;

  try {
    body = text ? JSON.parse(text) : null;
  }
  catch {
    // Not JSON — an HTML error page from a proxy, most likely.
    body = null;
  }

  if (!response.ok) {
    // Prefer the server's own message; fall back to the status code's plain meaning.
    return fail(errorText(body) || statusMessage(response.status), response.status, body);
  }

  return body as T;
}

/**
 * Signs in and stores the session.
 *
 * Two details are hidden here. The token arrives in the `set-auth-token` **response
 * header**, not in the body — which only works because the API lists that header in its
 * CORS `exposeHeaders`. And the response carries no profile, so `/me` supplies the name and
 * role the UI needs.
 */
export async function signIn(username: string, password: string): Promise<Session> {
  let response: Response;

  try {
    response = await fetchWithTimeout(`${BASE}/api/auth/sign-in/username`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
  }
  catch (cause) {
    const aborted = (cause as Error)?.name === "AbortError";
    throw new ApiError(
      aborted
        ? "Timed out reaching the server — check it's running and reload."
        : `Can't reach the server at ${BASE} — check it's running and reload.`,
      0,
    );
  }

  if (response.status === 401) {
    throw new ApiError("Wrong username or password.", 401);
  }

  // Sign-in is rate limited server-side; without this the user just sees "Bad request".
  if (response.status === 429) {
    throw new ApiError("Too many attempts — wait a few seconds and try again.", 429);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      errorText(body) || statusMessage(response.status),
      response.status,
      body,
    );
  }

  const token = response.headers.get("set-auth-token");

  if (!token) {
    // Cross-origin, this means the API is not exposing the header via CORS.
    throw new ApiError(
      "Signed in, but no session token came back — check the API's CORS exposeHeaders.",
      response.status,
    );
  }

  const profileResponse = await fetchWithTimeout(`${BASE}/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!profileResponse.ok) {
    throw new ApiError(statusMessage(profileResponse.status), profileResponse.status);
  }

  const profile = (await profileResponse.json()) as {
    email: string;
    id: number;
    name: string;
    role: null | string;
    username: null | string;
  };

  const session: Session = {
    email: profile.email,
    name: profile.name,
    role: profile.role,
    token,
    userId: profile.id,
    username: profile.username,
  };

  saveSession(session);
  return session;
}

/** Signs out locally and tells the API to invalidate the session. Best effort. */
export async function signOut(): Promise<void> {
  const token = getSession()?.token;

  if (token) {
    await fetch(`${BASE}/api/auth/sign-out`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {
      // The local session is cleared either way — an unreachable server must not leave
      // someone stuck signed in.
    });
  }

  clearSession();
}
