/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { EXPECTED_CONSOLE, expected, said } from "../../e2e/console";

/**
 * The clean-console gate's exceptions (e2e/console.ts). Each must let through
 * exactly the line it names and nothing near it: a pattern loose enough to
 * pass a real error would make the gate decorative.
 */

const none = new Set<string>();
const line = (text: string, url = "http://127.0.0.1:3210/") => ({ text, url });

describe("the console lines a test may hear", () => {
  it("are seven, each with its reason", () => {
    expect(EXPECTED_CONSOLE.map((known) => known.why)).toEqual([
      "the strict CSP twin's reports",
      "the report endpoint refusing a report",
      "WebKit ignoring COEP credentialless",
      "headless Chromium's GPU stall",
      "the files of a page Next fetched ahead",
      "WebKit cancelling Next's prefetch as the page leaves",
      "Sanity's CDN slower than the image optimiser waits",
    ]);
  });

  it("let through the image optimiser timing out on Sanity's CDN, and nothing else it answers", () => {
    const timedOut =
      "Failed to load resource: the server responded with a status of 504 (Gateway Timeout)";
    const sanity =
      "http://127.0.0.1:3210/_next/image?url=https%3A%2F%2Fcdn.sanity.io%2Fimages%2Fnqc5m5ls%2Fci%2Fa-2560x1707.jpg&w=1080&q=75";
    expect(expected(line(timedOut, sanity), none, [])).toBe(true);
    // Our own picture, or another host's, timing out is still a failure.
    expect(
      expected(
        line(timedOut, "http://127.0.0.1:3210/_next/image?url=%2Fabout%2Fa.jpg&w=1080&q=75"),
        none,
        [],
      ),
    ).toBe(false);
    expect(expected(line(timedOut, "http://127.0.0.1:3210/api/lead"), none, [])).toBe(false);
    expect(
      expected(
        line(
          "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
          sanity,
        ),
        none,
        [],
      ),
    ).toBe(false);
  });

  const unused = (file: string, words = "Please make sure it wasn't preloaded for nothing.") =>
    `The resource http://127.0.0.1:3210${file} was preloaded using link preload but not used within a few seconds from the window's load event. ${words}`;

  it("let through another page's stylesheets, fetched ahead, on any page and in both browsers", () => {
    const css = "/_next/static/chunks/3-_9vkpn9gian.css";
    expect(expected(line(unused(css)), none, [])).toBe(true);
    expect(expected(line(unused(css), ""), none, [])).toBe(true);
    expect(
      expected(line(unused(css, "Please make sure it has an appropriate `as` value.")), none, []),
    ).toBe(true);
  });

  it("let through the homepage's first screen on another page, never on the homepage", () => {
    for (const file of ["/hero/glass/ground.webp", "/hero/brands/tis.png"]) {
      expect(expected(line(unused(file), "http://127.0.0.1:3210/about"), none, [])).toBe(true);
      expect(expected(line(unused(file), "http://127.0.0.1:3210/"), none, [])).toBe(false);
      expect(expected(line(unused(file), ""), none, [])).toBe(false);
    }
  });

  it("stop a page's own picture preloaded and not used, and a script", () => {
    for (const file of ["/about/icons/visit.svg", "/_next/static/chunks/0abc.js"]) {
      expect(expected(line(unused(file), "http://127.0.0.1:3210/about"), none, [])).toBe(false);
    }
  });

  it("let through WebKit failing a prefetch as the page leaves, and no other refused fetch", () => {
    const leaving = "/127.0.0.1:3210/blog?_rsc=JXA8ZHAgSBb7qYQG due to access control checks.";
    expect(expected({ text: leaving, url: "" }, none, [])).toBe(true);
    expect(
      expected(
        {
          text: "Fetch API cannot load http://127.0.0.1:3210/api/lead due to access control checks.",
          url: "",
        },
        none,
        [],
      ),
    ).toBe(false);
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

  it("print a line as its text and then its address, or no url", () => {
    expect(said(line("x", "http://127.0.0.1:3210/a"))).toBe("x (http://127.0.0.1:3210/a)");
    expect(said(line("x", ""))).toBe("x (no url)");
  });

  it("match a test's own allowance against the address too", () => {
    const allow = [/fonts\.example\/\S+\.woff2/];
    expect(
      expected(line("Failed to load resource", "https://fonts.example/a.woff2"), none, allow),
    ).toBe(true);
    expect(
      expected(line("Failed to load resource", "https://other.example/a.woff2"), none, allow),
    ).toBe(false);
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
    // A page error goes through the same list as a console line.
    expect(fixtures).toContain(
      'expected({ text: error.message, url: "" }, documents, consoleAllow)',
    );
    expect(fixtures).toContain("the console was not clean");
  });

  it("knows a document's own error status from its navigation response", () => {
    expect(fixtures).toContain("isNavigationRequest() && response.status() >= 400");
  });
});
