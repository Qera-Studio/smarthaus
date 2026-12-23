import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";
import regexp from "eslint-plugin-regexp";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Full jsx-a11y recommended rules (eslint-config-next only ships a subset).
    // Plugin is already registered by eslint-config-next, so only spread rules,
    // and only on the files it registers it for: it leaves out .cjs, and a rule
    // whose plugin is missing stops the whole run.
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: jsxA11y.flatConfigs.recommended.rules,
  },
  {
    // Under the [lang] root layout Next's rule reads every one-segment href as a
    // page, so unit tests' plain <a> fixtures tripped it. The site's code keeps it.
    files: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  {
    // Specs take `test` from e2e/fixtures.ts, which carries the suite-wide
    // defaults, and run axe only through e2e/checks.ts, so no suite can run a
    // narrower axe than the rest.
    files: ["e2e/**/*.ts"],
    ignores: ["e2e/fixtures.ts", "e2e/checks.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@playwright/test",
              importNames: ["test"],
              message: "Import test from ./fixtures, which carries the suite-wide defaults.",
            },
            {
              name: "@axe-core/playwright",
              message: "Use expectAccessible from ./checks, which runs every axe rule.",
            },
          ],
        },
      ],
    },
  },
  {
    // The checks module is the one place axe is imported; `test` still comes
    // from the fixtures like everywhere else.
    files: ["e2e/checks.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@playwright/test",
              importNames: ["test"],
              message: "Import test from ./fixtures, which carries the suite-wide defaults.",
            },
          ],
        },
      ],
    },
  },
  {
    // A catch that stays silent says why, and a value is typed, never forced
    // through unknown (gap 83). Tests may still force a fake into place.
    // No import cycle: one leaves a module half-loaded when the other runs,
    // undefined until it is not. Type-only imports are erased, so they pass;
    // packages are not walked, which keeps `pnpm lint` near a minute.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-empty": "error",
      "import/no-cycle": ["error", { ignoreExternal: true }],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "TSAsExpression > TSAsExpression.expression[typeAnnotation.type='TSUnknownKeyword']",
          message:
            "Type it instead: a type guard, a declared global, or one cast, never `as unknown as`.",
        },
      ],
    },
  },
  {
    // ReDoS (gap 83): no pattern whose time grows faster than its input, where
    // one long field, message or file could hold a request or a build. Tests
    // are left out: they read our own files, and a slow one is a slow test.
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.{js,mjs,ts}"],
    ignores: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
    plugins: { regexp },
    rules: { "regexp/no-super-linear-backtracking": "error" },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "coverage/**",
    // Static assets: pictures, marks and icons, nothing to lint.
    "public/**",
    // The standards submodule is documentation, read-only from this repo.
    "qera-system/**",
    // macOS Finder duplicates ("name 2.ts"). Never code; see .gitignore.
    "**/* [2-9].*",
  ]),
]);

export default eslintConfig;
