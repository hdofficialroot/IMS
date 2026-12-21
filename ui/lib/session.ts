/**
 * The signed-in session, as this app stores it.
 *
 * localStorage rather than a cookie, deliberately: the UI and the API are separate origins
 * in production, so the token travels as an `Authorization: Bearer` header. A same-site
 * cookie would simply not be sent. The trade-off is that a cross-site scripting bug can
 * read the token — which is the price of the cross-origin split, and the reason to keep
 * `dangerouslySetInnerHTML` out of this codebase.
 *
 * If you later serve the SPA and the API from ONE Worker, switch to Better Auth's cookie
 * session and delete this file: same origin means no CORS, no exposed header, and no token
 * sitting in reachable storage.
 */
export type Session = {
  email: string;
  name: string;
  role: null | string;
  token: string;
  userId: number;
  username: null | string;
};

const KEY = "app.session";

/** Notifies every hook in every tab, including this one — `storage` does not self-fire. */
const CHANGED = "app:session";

/**
 * The parsed session, cached.
 *
 * `useSession` reads this through `useSyncExternalStore`, which compares snapshots by
 * reference and re-renders whenever they differ. Parsing the JSON on every call would
 * return a new object every time, so React would see an endlessly changing store and spin
 * — "The result of getSnapshot should be cached to avoid an infinite loop". Hence one
 * cached value, invalidated only when something actually changes it.
 */
let snapshot: Session | null = null;
let loaded = false;

function read(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null;
  }
  catch {
    // Corrupt or partially-written value. Treat as signed out rather than crashing the app
    // on every render.
    return null;
  }
}

/** Re-reads storage and keeps the cached object if the stored value is unchanged. */
function refresh(): void {
  const next = read();

  // Compare serialised, not by reference: a `storage` event from another tab always brings
  // a freshly parsed object, and swapping the snapshot for an equal one re-renders every
  // consumer for nothing.
  if (JSON.stringify(next) !== JSON.stringify(snapshot)) {
    snapshot = next;
  }

  loaded = true;
}

export function getSession(): Session | null {
  if (!loaded)
    refresh();
  return snapshot;
}

export function saveSession(session: Session): void {
  localStorage.setItem(KEY, JSON.stringify(session));
  snapshot = session;
  loaded = true;
  window.dispatchEvent(new Event(CHANGED));
}

export function clearSession(): void {
  localStorage.removeItem(KEY);
  snapshot = null;
  loaded = true;
  window.dispatchEvent(new Event(CHANGED));
}

/**
 * Subscribes to sign-in/sign-out, in this tab and in others. Returns an unsubscribe.
 *
 * Refreshing the cache here — before notifying — is what makes a sign-out in another tab
 * reach this one: the `storage` event says something changed, and only a re-read says what.
 */
export function onSessionChange(listener: () => void): () => void {
  const handler = () => {
    refresh();
    listener();
  };

  window.addEventListener(CHANGED, handler);
  window.addEventListener("storage", handler);

  return () => {
    window.removeEventListener(CHANGED, handler);
    window.removeEventListener("storage", handler);
  };
}
