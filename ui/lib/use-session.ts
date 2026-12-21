import type { Session } from "./session";

import { useSyncExternalStore } from "react";
import { getSession, onSessionChange } from "./session";

/**
 * The current session, re-rendering on sign-in and sign-out — including a sign-out that
 * happened in another tab, or one that `lib/api.ts` triggered on a 401.
 *
 * `useSyncExternalStore` rather than `useState` + an effect: the store lives outside React
 * (localStorage plus a window event), and this is the API built for exactly that. It also
 * avoids the flash of signed-out UI that an effect-based version shows on first paint.
 */
export function useSession(): Session | null {
  return useSyncExternalStore(onSessionChange, getSession, () => null);
}
