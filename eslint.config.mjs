import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";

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
    // Unit tests render plain <a> fixtures (an IntersectionObserver target, a
    // link to measure). Under the [lang] root layout, Next's rule reads
    // /[lang] as every one-segment address, so each fixture's href looked
    // like a page of the site (found 2026-12-04). The site's own code keeps it.
    files: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  {
    // Specs take `test` from e2e/fixtures.ts, which switches the hero's villa
    // off unless a spec opts in. Importing it from @playwright/test skips that.
    // And they run axe only through e2e/checks.ts, so no suite can run a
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
