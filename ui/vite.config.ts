import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * No dev proxy. The browser talks to the API Worker directly, in development and in
 * production alike, at whatever `VITE_API_BASE` points to.
 *
 * There WAS a `/api` proxy here. It removed CORS from development — and that was the
 * problem: dev and production then exercised different network paths, so a wrong
 * `CORS_ORIGIN` stayed invisible until deploy, where it surfaces as "can't reach the
 * server" with a server that is up and healthy and nothing in its logs. It also forced a
 * path rewrite, which Better Auth's own `/api/auth/*` routes had to be double-prefixed to
 * survive (`/api/api/auth/...`).
 *
 * Talking to the real origin from the start costs one line in `.env` and exercises CORS on
 * your machine, where a mistake is cheap.
 */
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  server: {
    // Listen on the LAN so on-device testing works. The API must also be reachable from
    // the device — run it with `npm run dev -- --ip 0.0.0.0` and point VITE_API_BASE at
    // this machine's LAN address rather than localhost.
    host: true,
    port: 5173,
  },
  build: {
    // A source map that ships is a source map an attacker reads. Flip to `true` while
    // debugging a production-only bug, then flip it back.
    sourcemap: false,
  },
});
