import type { Config } from "jest";
import nextJest from "next/jest.js";

const createJestConfig = nextJest({ dir: "./" });

// Coverage is judged by scripts/coverage-gate.mjs, not coverageThreshold,
// which cannot hold changed lines to their own bar.
const config: Config = {
  coverageProvider: "v8",
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  // The key must match next/jest's CSS Modules key exactly, or theirs, first,
  // shadows it. src/__tests__/strict-style-proxy.test.ts fails if this drifts.
  moduleNameMapper: {
    "^.+\\.module\\.(css|sass|scss)$": "<rootDir>/__mocks__/strictStyleProxy.js",
  },
  // macOS Finder's duplicates ("a.test 2.ts", "Hero 2/") would run twice.
  testPathIgnorePatterns: [
    "<rootDir>/node_modules/",
    "<rootDir>/e2e/",
    "<rootDir>/coverage/",
    // Fixtures that deliberately fail; scripts/__tests__/console-guard.test.ts
    // runs them one at a time in a child process.
    "/guard-fixtures/",
    // Shared setup a suite imports, not a suite; the ratio counts it as test code.
    "/__tests__/helpers/",
    " \\d+[./]",
  ],
  // Keep in step with isCoverable() in scripts/coverage-gate.mjs; the gate
  // fails loudly on a touched file that is missing from the report.
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "!src/**/index.ts",
    "!src/**/*.d.ts",
    "!src/**/__tests__/**",
    "!src/**/*.test.{ts,tsx}",
    "!src/content/**",
    "!**/* 2.*",
  ],
  coverageReporters: ["json-summary", "lcov", "text-summary"],
};

export default createJestConfig(config);
