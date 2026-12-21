/**
 * A `{ data, error }` discriminated union for operations that can fail.
 *
 * Services return this instead of throwing, so a handler branches on a value rather than
 * wrapping every call in try/catch — and so the type system forces the failure path to be
 * considered before `data` can be read.
 */
export type Result<T> = { data: null; error: Error } | { data: T; error: null };

/**
 * Runs `operation` and captures any throw as `{ data: null, error }`.
 *
 * Accepts either a promise or a thunk. Prefer the thunk form when the work itself can
 * throw synchronously before returning a promise — with a bare promise, that throw escapes
 * before `tryCatch` is ever called.
 */
export async function tryCatch<T>(
  operation: Promise<T> | (() => Promise<T>),
): Promise<Result<T>> {
  try {
    const data = await (typeof operation === "function"
      ? operation()
      : operation);
    return { data, error: null };
  }
  catch (cause) {
    return {
      data: null,
      error: cause instanceof Error ? cause : new Error(String(cause)),
    };
  }
}
