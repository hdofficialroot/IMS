import type { Toast } from "@/lib/toast";

import { useEffect, useState } from "react";
import { onToast } from "@/lib/toast";

const DISMISS_AFTER_MS = 5000;

/** Renders transient messages raised anywhere via `toast()`. Mounted once, at the root. */
export default function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    // Every queued dismissal is tracked so unmounting can cancel it. Without this a toast
    // raised just before navigation fires its timer against a component that is gone, and
    // React warns about setting state on an unmounted tree.
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const unsubscribe = onToast((next) => {
      setToasts(current => [...current, next]);

      const timer = setTimeout(() => {
        setToasts(current => current.filter(item => item.id !== next.id));
        timers.delete(timer);
      }, DISMISS_AFTER_MS);

      timers.add(timer);
    });

    return () => {
      unsubscribe();
      for (const timer of timers)
        clearTimeout(timer);
    };
  }, []);

  if (toasts.length === 0)
    return null;

  return (
    // `aria-live` so a screen reader announces a failure the sighted user sees in the
    // corner. Without it the message is invisible to anyone not looking there.
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map(item => (
        <div key={item.id} className={`toast toast--${item.kind}`}>
          <span>{item.message}</span>
          <button
            type="button"
            className="toast__close"
            aria-label="Dismiss"
            onClick={() =>
              setToasts(current => current.filter(each => each.id !== item.id))}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
