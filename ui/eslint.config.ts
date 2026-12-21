import antfu from "@antfu/eslint-config";

/**
 * Same base as `api/eslint.config.ts` — antfu owns the rules and the formatting, and there
 * is no Prettier, because `eslint-config-prettier` would switch off the `style/*` rules that
 * do the formatting.
 *
 * The two packages lint independently: separate configs, separate node_modules, separate
 * `npm run lint`. They agree on style by convention, not by sharing a file — sharing one
 * across a package boundary is the coupling this repo avoids everywhere else.
 *
 * Before adding a rule, check whether antfu already sets it:
 *
 *   npx eslint --print-config main.tsx | grep <rule-name>
 */
export default antfu(
  {
    // React support. Antfu detects it from package.json, but stating it means a fresh
    // clone does not silently lint JSX with the plain TypeScript rule set.
    react: true,

    // Matches api/ and every code sample in the docs.
    stylistic: {
      semi: true,
      quotes: "double",
    },

    // Deliberate fragments in the docs — see the note in api/eslint.config.ts.
    markdown: false,
  },

  {
    rules: {
      // `any` is worth a nudge; antfu turns it off entirely. A warning, never a blocker.
      "ts/no-explicit-any": "warn",

      // This codebase uses `type` throughout, matching api/ and the shapes in docs/API.md.
      "ts/consistent-type-definitions": ["error", "type"],

      // Config files run in Node, where reading `process.env` via the global is the
      // ordinary way to do it.
      "node/prefer-global/process": "off",
    },
  },

  {
    // tsconfig is grouped by concern — target and modules, then strictness, then emit.
    // Alphabetising it destroys that for no gain.
    files: ["tsconfig.json"],
    rules: {
      "jsonc/sort-keys": "off",
    },
  },

  {
    // React components are PascalCase by convention — `AppShell.tsx`, not `app-shell.tsx` —
    // while `lib/` is kebab-case, and the directories themselves are lowercase. The rule
    // checks directory names too, so a single `pascalCase` would demand `Components/`.
    // Allowing both cases still rules out snake_case and SCREAMING_CASE, which is the part
    // worth enforcing.
    //
    // This is the one place ui/ and api/ deliberately disagree: api/ is strictly kebab-case,
    // because its route pattern depends on predictable `posts.routes.ts` names. Neither
    // package can see the other's config, so there is no conflict to resolve.
    rules: {
      "unicorn/filename-case": [
        "error",
        { cases: { kebabCase: true, pascalCase: true } },
      ],
    },
  },
);
