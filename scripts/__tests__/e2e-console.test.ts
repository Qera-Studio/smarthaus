/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { EXPECTED_CONSOLE, expected } from "../../e2e/console";

/**
 * The clean-console gate's exceptions (e2e/console.ts). Each must let through
 * exactly the line it names and nothing near it: a pattern loose enough to
 * pass a real error would make the gate decorative.
 */

const none = new Set<string>();
const line = (text: string, url = "http://127.0.0.1:3210/") => ({ text, url });

describe("the console lines a test may hear", () => {
  it("are four, each with its reason", () => {
    expect(EXPECTED_CONSOLE.map((known) => known.why)).toEqual([
      "the strict CSP twin's reports",
      "the report endpoint refusing a report",
      "WebKit ignoring COEP credentialless",
      "headless Chromium's GPU stall",
    ]);
  });

  it("let through the strict twin's reports, in Chromium's words and WebKit's", () => {
    expect(
      expected(
        line(
          "Applying inline style violates the following Content Security Policy directive 'style-src 'self''. The policy is report-only, so the violation has been logged but no further action has been taken.",
        ),
        none,
        [],
      ),
    ).toBe(true);
    expect(
      expected(
        line("[Report Only] Refused to execute a script because its hash does not appear"),
        none,
        [],
      ),
    ).toBe(true);
  });

  it("stop an enforced CSP violation, which never says report-only", () => {
    expect(
      expected(
        line(
          "Refused to load the script because it violates the following Content Security Policy directive: \"script-src 'self'\". The action has been blocked.",
        ),
        none,
        [],
      ),
    ).toBe(false);
  });

  it("let through a refused report only from the report endpoint", () => {
    const refused =
      "Failed to load resource: the server responded with a status of 429 (Too Many Requests)";
    expect(expected(line(refused, "http://127.0.0.1:3210/api/csp-report"), none, [])).toBe(true);
    expect(expected(line(refused, "http://127.0.0.1:3210/api/lead"), none, [])).toBe(false);
    expect(
      expected(
        line(
          "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
          "http://127.0.0.1:3210/api/csp-report",
        ),
        none,
        [],
      ),
    ).toBe(false);
  });

  it("let through WebKit's COEP notice and headless Chromium's GPU stall, word for word", () => {
    expect(
      expected(
        line(
          "The Cross-Origin-Embedder-Policy header value 'credentialless' is not supported and is ignored (treated as 'unsafe-none').",
        ),
        none,
        [],
      ),
    ).toBe(true);
    expect(
      expected(
        line(
          "[.WebGL-0x1]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels",
        ),
        none,
        [],
      ),
    ).toBe(true);
  });

  it("let through a document's own error status, and no other failed load", () => {
    const missing = "http://127.0.0.1:3210/this-page-does-not-exist";
    const failed = "Failed to load resource: the server responded with a status of 404 (Not Found)";
    expect(expected(line(failed, missing), new Set([missing]), [])).toBe(true);
    expect(
      expected(line(failed, "http://127.0.0.1:3210/missing.png"), new Set([missing]), []),
    ).toBe(false);
    expect(expected(line("TypeError: x is undefined", missing), new Set([missing]), [])).toBe(
      false,
    );
  });

  it("let through what a test names, and only that", () => {
    const allow = [/^Uncaught Error: e2e/];
    expect(expected(line("Uncaught Error: e2e boom"), none, allow)).toBe(true);
    expect(expected(line("Uncaught Error: something else"), none, allow)).toBe(false);
  });

  it("stop everything else: an error, a warning, a log", () => {
    for (const text of [
      "Warning: Each child in a list should have a unique key prop",
      "Hydration failed because the server rendered HTML didn't match the client",
      "hello",
    ]) {
      expect(expected(line(text), none, [])).toBe(false);
    }
  });
});

describe("the fixture that holds it", () => {
  const fixtures = readFileSync(path.resolve(__dirname, "..", "..", "e2e", "fixtures.ts"), "utf8");

  it("runs for every test, and is off for none by default", () => {
    expect(fixtures).toMatch(/consoleGate: \[[\s\S]*?\{ auto: true \}/);
    expect(fixtures).toContain("consoleAllow: [[], { option: true }]");
  });

  it("listens to every console line and every uncaught error, and fails on what is left", () => {
    expect(fixtures).toContain('page.on("console"');
    expect(fixtures).toContain('page.on("pageerror"');
    expect(fixtures).toContain("the console was not clean");
  });

  it("knows a document's own error status from its navigation response", () => {
    expect(fixtures).toContain("isNavigationRequest() && response.status() >= 400");
  });
});
