/**
 * A tiny event bus for transient messages.
 *
 * Deliberately not React state: `lib/api.ts` needs to raise a toast from inside a fetch
 * helper that no component owns, and threading a context through every call site would put
 * a hook where a plain function belongs.
 */
export type ToastKind = "error" | "info" | "success";

export type Toast = {
  id: number;
  kind: ToastKind;
  message: string;
};

const EVENT = "app:toast";

let nextId = 1;

export function toast(message: string, kind: ToastKind = "info"): void {
  const detail: Toast = { id: nextId++, kind, message };
  window.dispatchEvent(new CustomEvent<Toast>(EVENT, { detail }));
}

export function onToast(listener: (toast: Toast) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<Toast>).detail);

  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
