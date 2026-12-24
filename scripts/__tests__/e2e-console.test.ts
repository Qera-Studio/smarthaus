/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { EXPECTED_CONSOLE, expected, ownPreloads, said } from "../../e2e/console";

/**
 * The clean-console gate's exceptions (e2e/console.ts). Each must let through
 * exactly the line it names and nothing near it: a pattern loose enough to
 * pass a real error would make the gate decorative.
 */

const none = new Set<string>();
const line = (text: string, url = "http://127.0.0.1:3210/") => ({ text, url });
/** Whether the gate lets a line through, with nothing allowed beyond the list itself. */
const passes = (text: string, url?: string) => expected(line(text, url), none, [], none);

describe("the console lines a test may hear", () => {
  it("are seven, each with its reason", () => {
    expect(EXPECTED_CONSOLE.map((known) => known.why)).toEqual([
      "WebKit noting on a reload that the page is not cross-origin isolated",
      "headless Chromium's GPU stall",
      "the files of a page Next fetched ahead",
      "WebKit fetching a page's own font again past its preload",
      "WebKit fetching a page's own chunk again past its preload",
      "WebKit cancelling Next's prefetch as the page leaves",
      "Sanity's CDN slower than the image optimiser waits",
    ]);
  });

  it("let through the image optimiser timing out on Sanity's CDN, and nothing else it answers", () => {
    const timedOut =
      "Failed to load resource: the server responded with a status of 504 (Gateway Timeout)";
    const sanity =
      "http://127.0.0.1:3210/_next/image?url=https%3A%2F%2Fcdn.sanity.io%2Fimages%2Fnqc5m5ls%2Fci%2Fa-2560x1707.jpg&w=1080&q=75";
    expect(passes(timedOut, sanity)).toBe(true);
    // Our own picture, or another host's, timing out is still a failure.
    expect(
      passes(timedOut, "http://127.0.0.1:3210/_next/image?url=%2Fabout%2Fa.jpg&w=1080&q=75"),
    ).toBe(false);
    expect(passes(timedOut, "http://127.0.0.1:3210/api/lead")).toBe(false);
    expect(
      passes(
        "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
        sanity,
      ),
    ).toBe(false);
  });

  const unused = (file: string, words = "Please make sure it wasn't preloaded for nothing.") =>
    `The resource http://127.0.0.1:3210${file} was preloaded using link preload but not used within a few seconds from the window's load event. ${words}`;

  // The homepage's head, as its server HTML writes it (2026-12-04 build).
  const home = ownPreloads(
    [
      '<link rel="preload" href="/_next/static/media/82450a180bcad83c-s.p.0p-wng2nn8o-p.woff2" as="font" crossorigin="" type="font/woff2"/>',
      '<link rel="preload" href="/hero/glass/ground.webp" as="image" fetchPriority="high"/>',
      '<link rel="preload" as="image" imageSrcSet="/_next/image?url=%2Fa.png&amp;w=256&amp;q=75 256w, /_next/image?url=%2Fa.png&amp;w=640&amp;q=75 640w" imageSizes="30vw"/>',
      '<link rel="preload" href="/_next/static/chunks/3-_9vkpn9gian.css" as="style"/>',
      '<link rel="stylesheet" href="/_next/static/chunks/other.css"/>',
      '<link rel="preload" as="script" fetchPriority="low" href="/_next/static/chunks/3j9xlvvofe2gx.js"/>',
    ].join(""),
  );

  it("read a page's own preloads from its server HTML, by path and query", () => {
    expect([...home].sort()).toEqual(
      [
        "/_next/image?url=%2Fa.png&w=256&q=75",
        "/_next/image?url=%2Fa.png&w=640&q=75",
        "/_next/static/chunks/3-_9vkpn9gian.css",
        "/_next/static/chunks/3j9xlvvofe2gx.js",
        "/_next/static/media/82450a180bcad83c-s.p.0p-wng2nn8o-p.woff2",
        "/hero/glass/ground.webp",
      ].sort(),
    );
    expect(ownPreloads("<p>no head</p>").size).toBe(0);
  });

  it("let through another page's files, fetched ahead, with or without an address", () => {
    for (const file of [
      "/hero/glass/ground.webp",
      "/hero/brands/tis.svg",
      "/_next/static/media/82450a180bcad83c-s.p.0p-wng2nn8o-p.woff2",
      "/_next/static/chunks/3-_9vkpn9gian.css",
      "/_next/image?url=%2Fa.png&w=1080&q=75",
    ]) {
      expect(passes(unused(file), "http://127.0.0.1:3210/about")).toBe(true);
      expect(passes(unused(file), "")).toBe(true);
    }
    expect(passes(unused("/x.css", "Please make sure it has an appropriate `as` value."))).toBe(
      true,
    );
  });

  it("stop a page's own preload unused, whatever it is, and say which", () => {
    for (const file of [
      "/hero/glass/ground.webp",
      "/_next/static/media/82450a180bcad83c-s.p.0p-wng2nn8o-p.woff2",
      "/_next/static/chunks/3-_9vkpn9gian.css",
      "/_next/static/chunks/3j9xlvvofe2gx.js",
      "/_next/image?url=%2Fa.png&w=640&q=75",
    ]) {
      expect(expected(line(unused(file), ""), none, [], home)).toBe(false);
    }
    // One width of a picture is not another.
    expect(
      expected(line(unused("/_next/image?url=%2Fa.png&w=1080&q=75"), ""), none, [], home),
    ).toBe(true);
  });

  it("let through WebKit failing a prefetch as the page leaves, and no other refused fetch", () => {
    const leaving = "/127.0.0.1:3210/blog?_rsc=JXA8ZHAgSBb7qYQG due to access control checks.";
    expect(passes(leaving, "")).toBe(true);
    expect(
      passes(
        "Fetch API cannot load http://127.0.0.1:3210/api/lead due to access control checks.",
        "",
      ),
    ).toBe(false);
  });

  it("let through a page's own font unused only when the page fetched it twice", () => {
    const font = "/fonts/readex-pro-arabic.1a432d26.woff2";
    const picture = "/hero/glass/ground.webp";
    const own = new Set([font, picture]);
    const heard = (path: string, twice: ReadonlySet<string>) =>
      expected(line(unused(path), ""), none, [], own, twice);
    expect(heard(font, new Set([font]))).toBe(true);
    // Fetched once, the preload truly went unused.
    expect(heard(font, none)).toBe(false);
    expect(heard(font, new Set([picture]))).toBe(false);
    // Only a font: an own picture fetched twice still fails.
    expect(heard(picture, new Set([picture]))).toBe(false);
    // Only the fonts folder, by path, not a name that ends the same way.
    const elsewhere = "/_next/static/media/readex-pro-arabic.woff2";
    expect(
      expected(line(unused(elsewhere), ""), none, [], new Set([elsewhere]), new Set([elsewhere])),
    ).toBe(false);
    // Without a set of its own, a caller hears nothing fetched twice.
    expect(expected(line(unused(font), ""), none, [], own)).toBe(false);
  });

  describe("a page's own chunk unused (checklist 267)", () => {
    const chunk = "/_next/static/chunks/3e9sddni72pq4.js";
    const own = new Set([chunk]);
    const twice = new Set([chunk]);
    const entry = EXPECTED_CONSOLE.find((known) => known.why.includes("own chunk again"))!;
    const heard = (path: string, ownSet: ReadonlySet<string>, twiceSet: ReadonlySet<string>) =>
      entry.matches(line(unused(path), ""), ownSet, twiceSet);

    it("is let through when it is a chunk, the page's own preload, and fetched twice", () => {
      expect(heard(chunk, own, twice)).toBe(true);
      expect(expected(line(unused(chunk), ""), none, [], own, twice)).toBe(true);
    });

    it("is not, for anything but a chunk's script, even the page's own and fetched twice", () => {
      for (const other of [
        "/_next/static/chunks/3-_9vkpn9gian.css",
        "/_next/static/media/3e9sddni72pq4.js",
        "/hero/glass/ground.webp",
        "/x/_next/static/chunks/3e9sddni72pq4.js",
        "/_next/static/chunks/3e9sddni72pq4.js?v=1",
      ]) {
        expect(heard(other, new Set([other]), new Set([other]))).toBe(false);
      }
    });

    it("is not, by this entry, when the page did not preload it itself", () => {
      // Another page's files, fetched ahead, are the entry above's to let through.
      expect(heard(chunk, none, twice)).toBe(false);
    });

    it("is not when the page fetched it once", () => {
      expect(heard(chunk, own, none)).toBe(false);
      expect(heard(chunk, own, new Set(["/_next/static/chunks/0dreza-3ihcae.js"]))).toBe(false);
    });

    it("still fails the gate when preloaded and never fetched again: a preload truly unused", () => {
      expect(expected(line(unused(chunk), ""), none, [], own, none)).toBe(false);
      expect(expected(line(unused(chunk), ""), none, [], own)).toBe(false);
    });
  });

  it("stop a report-only violation, since the only report-only policy left is Trusted Types", () => {
    expect(
      passes(
        "[Report Only] This document requires 'TrustedScriptURL' assignment. The action has been blocked.",
      ),
    ).toBe(false);
    expect(
      passes(
        "Applying inline style violates the following Content Security Policy directive 'style-src 'self''. The policy is report-only, so the violation has been logged but no further action has been taken.",
      ),
    ).toBe(false);
  });

  it("stop an enforced CSP violation, which never says report-only", () => {
    expect(
      passes(
        "Refused to load the script because it violates the following Content Security Policy directive: \"script-src 'self'\". The action has been blocked.",
      ),
    ).toBe(false);
  });

  it("stop the report endpoint refusing a report, since a report is itself a finding", () => {
    const refused =
      "Failed to load resource: the server responded with a status of 429 (Too Many Requests)";
    expect(passes(refused, "http://127.0.0.1:3210/api/csp-report")).toBe(false);
  });

  it("let through WebKit's reload notice and headless Chromium's GPU stall, word for word, and no COEP notice", () => {
    expect(
      passes(
        "This document is not cross-origin isolated because the Cross-Origin-Embedder-Policy header is missing (it must be 'require-corp'). window.crossOriginIsolated is false and SharedArrayBuffer is unavailable.",
      ),
    ).toBe(true);
    expect(
      passes(
        "This document is not cross-origin isolated because the Cross-Origin-Opener-Policy header value is not 'same-origin'.",
      ),
    ).toBe(false);
    // The header is gone (2026-12-12): WebKit's notice would mean it came back.
    expect(
      passes(
        "The Cross-Origin-Embedder-Policy header value 'credentialless' is not supported and is ignored (treated as 'unsafe-none').",
      ),
    ).toBe(false);
    expect(
      passes(
        "[.WebGL-0x1]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels",
      ),
    ).toBe(true);
  });

  it("let through a document's own error status, and no other failed load", () => {
    const missing = "http://127.0.0.1:3210/this-page-does-not-exist";
    const failed = "Failed to load resource: the server responded with a status of 404 (Not Found)";
    expect(expected(line(failed, missing), new Set([missing]), [], none)).toBe(true);
    expect(
      expected(line(failed, "http://127.0.0.1:3210/missing.png"), new Set([missing]), [], none),
    ).toBe(false);
    expect(expected(line("TypeError: x is undefined", missing), new Set([missing]), [], none)).toBe(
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
      expected(line("Failed to load resource", "https://fonts.example/a.woff2"), none, allow, none),
    ).toBe(true);
    expect(
      expected(line("Failed to load resource", "https://other.example/a.woff2"), none, allow, none),
    ).toBe(false);
  });

  it("let through what a test names, and only that", () => {
    const allow = [/^Uncaught Error: e2e/];
    expect(expected(line("Uncaught Error: e2e boom"), none, allow, none)).toBe(true);
    expect(expected(line("Uncaught Error: something else"), none, allow, none)).toBe(false);
  });

  it("stop everything else: an error, a warning, a log", () => {
    for (const text of [
      "Warning: Each child in a list should have a unique key prop",
      "Hydration failed because the server rendered HTML didn't match the client",
      "hello",
    ]) {
      expect(passes(text)).toBe(false);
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
      'expected({ text: error.message, url: "" }, documents, consoleAllow, own, twice)',
    );
    expect(fixtures).toContain("the console was not clean");
  });

  it("hears what a page fetched twice in WebKit alone, afresh on each full load", () => {
    expect(fixtures).toMatch(
      /if \(browserName === "webkit"\) \{\s*page\.on\("request"[\s\S]*?request\.isNavigationRequest\(\) && request\.frame\(\) === page\.mainFrame\(\)\) \{\s*seen = new Set\(\);\s*twice = new Set\(\);/,
    );
    expect(fixtures).toContain("if (seen.has(path)) twice.add(path);");
    expect(fixtures).toContain("expected(line, documents, consoleAllow, own, twice)");
  });

  it("knows a document's own error status from its navigation response", () => {
    expect(fixtures).toContain("isNavigationRequest() && response.status() >= 400");
  });

  it("reads each full load's own preloads from the main frame's document, past redirects", () => {
    expect(fixtures).toContain("response.frame() === page.mainFrame()");
    expect(fixtures).toContain("(html) => (own = ownPreloads(html))");
    expect(fixtures).toContain("!(response.status() >= 300 && response.status() < 400)");
  });
});
