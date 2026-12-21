/**
 * Zod schemas derived from the database tables.
 *
 * Anything shaped by a table belongs here, never in a route folder — the tables are the
 * single source of truth and a request or response shape should not restate them. Route
 * folders keep only the contracts that have no table behind them (query parameters,
 * envelopes, aggregates).
 */
export * from "./posts";
