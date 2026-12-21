import antfu from "@antfu/eslint-config";

/**
 * Antfu's config is the base. It brings the TypeScript, import-sorting, unicorn, node,
 * regexp, jsonc and stylistic rule sets, and it owns formatting.
 *
 * Prettier is deliberately absent from this project: `eslint-config-prettier` switches off
 * every `style/*` rule, which is exactly the half of antfu's config that formats.
 *
 * Everything below is only what antfu does NOT cover, or where this repo deliberately
 * differs. Before adding a rule, check whether it is already set:
 *
 *   npx eslint --print-config src/app.ts | grep <rule-name>
 */
export default antfu(
  {
    // The house style the codebase and every doc code sample already use. Antfu's own
    // defaults are no-semicolon and single-quote; this is a preference, not a correctness
    // call, and it is the only place his formatting is overridden.
    stylistic: {
      semi: true,
      quotes: "double",
    },

    // Antfu lints fenced code blocks in markdown by default. The docs here are full of
    // deliberate fragments — a bare `createdAt: integer(...)` property, a two-line service
    // signature — which are illustrative, not compilable, so every one of them is a parse
    // error. The docs are prose about the code, not a second copy of it.
    markdown: false,

    // `gitignore: true` is antfu's default, so node_modules, dist, .wrangler and the
    // generated worker-configuration.d.ts are already excluded. These are files that ARE
    // committed but still must not be linted.
    ignores: [
      // drizzle-kit output — machine-written SQL and snapshots.
      "src/db/migrations/**",
      // Better Auth CLI output. Not ours to lint, format or hand-edit.
      "src/db/schema/auth.generated.ts",
    ],
  },

  {
    rules: {
      // --- not covered by antfu ---

      // `any` is worth a nudge in an API whose whole point is end-to-end types. Antfu turns
      // this off entirely. A warning, so it never blocks a legitimate use.
      "ts/no-explicit-any": "warn",

      // --- deliberately different from antfu ---

      // Antfu prefers `function foo() {}` at the top level. The service layer is written as
      // `export const listPosts = async (db, …) => {}` — a documented convention (see
      // AGENTS.md and api/README.md), and consistent across every route folder.
      "antfu/top-level-function": "off",

      // Antfu prefers `interface`. This codebase uses `type` throughout, including in the
      // published shapes in `src/types/`, and drizzle-zod infers types rather than
      // interfaces — so `type` is the form everything already speaks.
      "ts/consistent-type-definitions": ["error", "type"],

      // Direct conflict with `noPropertyAccessFromIndexSignature` in tsconfig.json, which
      // REQUIRES bracket access for index signatures — `process.env["FOO"]`. Leaving this on
      // makes the linter and the type checker demand opposite things.
      "dot-notation": "off",

      // Direct conflict with `noImplicitReturns` in tsconfig.json. A middleware that returns
      // a Response on one branch must `return;` explicitly on the others, and this rule
      // strips exactly those statements — `eslint --fix` then breaks `npm run typecheck`.
      "no-useless-return": "off",

      // On Workers, `process.env` is surfaced by the `nodejs_compat` flag and the global is
      // the documented way to read it (see wrangler.jsonc). Importing `node:process` would
      // work, but it is not how Workers code is normally written.
      "node/prefer-global/process": "off",
    },
  },

  {
    // Our filename convention is for source, not for docs — without this scope the rule
    // fires on README.md and demands it be renamed `readme.md`.
    files: ["**/*.ts"],
    rules: {
      // Kebab-case filenames. Antfu does not set this, and the route pattern depends on
      // predictable names (`posts.routes.ts`, `posts.handlers.ts`), so it is load-bearing
      // rather than cosmetic.
      "unicorn/filename-case": ["error", { case: "kebabCase" }],
    },
  },

  {
    // Node-run scripts and the test harness, neither of which is Worker code.
    files: ["scripts/**", "test/**"],
    rules: {
      // Scripts exist to print progress to a terminal.
      "no-console": "off",
      // Top-level await is the point of an ESM script and of the migration setup file —
      // there is no `main()` to await from.
      "antfu/no-top-level-await": "off",
    },
  },

  {
    // Ambient declaration files merge into existing namespaces — `Cloudflare.Env` here.
    // Declaration merging only works with `interface`; a `type` cannot be reopened, so this
    // is a language requirement, not a style choice.
    files: ["**/*.d.ts"],
    rules: {
      "ts/consistent-type-definitions": "off",
    },
  },

  {
    // Test titles name HTTP methods and routes — "GET /posts", "PATCH /posts/{id}".
    // Lowercasing them would make the report harder to scan, not easier.
    files: ["**/*.test.ts"],
    rules: {
      "test/prefer-lowercase-title": "off",
    },
  },

  {
    // tsconfig is grouped by concern — module resolution, then strictness, then emit — with
    // the groups separated by blank lines. Alphabetising it destroys that for no gain.
    files: ["tsconfig.json"],
    rules: {
      "jsonc/sort-keys": "off",
    },
  },
);
