/**
 * @jest-environment node
 */
// The fix to the page Sanity's build writes for the static Studio (checklist 264):
// the remote bridge script and the second Inter out, the icons under the base
// path, and a failed build when Sanity's page changes under it or loads from
// an origin the Studio's CSP refuses. The page below is Sanity 6.25's, cut to
// what the fix reads; the policy is the real one in public/_headers.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fixStudioPage, refused, studioLoads, studioPolicy } from "../studio-page.mjs";
import { isolatedEnv } from "../test-support/isolated-env";

const SCRIPT = path.resolve(__dirname, "..", "studio-page.mjs");
const HEADERS = readFileSync(path.resolve(__dirname, "..", "..", "public", "_headers"), "utf8");
const POLICY = studioPolicy(HEADERS);

const BRIDGE =
  '<script src="https://core.sanity-cdn.com/bridge.js" async type="module" data-sanity-core></script>\n';
const PAGE = [
  '<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/>',
  '<link rel="preconnect" href="https://nqc5m5ls.api.sanity.io" crossorigin>',
  '<meta content="noindex" name="robots"/>',
  '<link href="/static/favicon.ico" rel="icon" sizes="any"/>',
  '<link href="/static/manifest.webmanifest" rel="manifest"/>',
  '<script src="/studio/static/sanity-B33KSvmD.js" type="module"></script>',
  '<link href="/studio/static/sanity-QRT2B5HT.css" rel="stylesheet"/><style>\n',
  "  @font-face {\n    font-family: Inter;\n    font-weight: 400;\n",
  '    src: url("https://studio-static.sanity.io/Inter-Regular.woff2") format("woff2");\n  }\n',
  "  @font-face {\n    font-family: Inter;\n    font-weight: 900;\n",
  '    src: url("https://studio-static.sanity.io/Inter-Black.woff2") format("woff2");\n  }\n',
  "  html {\n    background-color: #f1f3f6;\n  }\n</style>",
  `${BRIDGE}</head><body><div id="sanity"></div></body></html>`,
].join("");

// What the page's own files hold, as Sanity 6.25 writes them, cut.
const CSS =
  '@font-face{font-family:Inter;src:url(https://design-system-static.sanity.io/InterVariable-latin.woff2)format("woff2")}' +
  ".a{background:url(data:image/svg+xml;base64,PHN2Zy8+)}";
const MANIFEST = JSON.stringify({ icons: [{ src: "/studio/static/favicon-96.png" }] });
const FILES: Record<string, string> = {
  "/studio/static/sanity-QRT2B5HT.css": CSS,
  "/studio/static/manifest.webmanifest": MANIFEST,
};
const read = (files: Record<string, string>) => (url: string) => {
  if (!(url in files)) throw new Error(`not in the build: ${url}`);
  return files[url]!;
};
const check = (html: string, files = FILES) => refused(POLICY, studioLoads(html, read(files)));

describe("fixStudioPage", () => {
  it("takes out Sanity's remote bridge script", () => {
    const fixed = fixStudioPage(PAGE);
    expect(fixed).not.toContain("sanity-cdn.com");
    expect(fixed).not.toContain("data-sanity-core");
    expect(fixed).toContain("</head><body>");
  });

  it("takes out the page's own Inter faces, which come from a host the Studio's CSP refuses", () => {
    const fixed = fixStudioPage(PAGE);
    expect(fixed).not.toContain("studio-static.sanity.io");
    expect(fixed).not.toContain("@font-face");
  });

  it("keeps the rest of the page's style", () => {
    expect(fixStudioPage(PAGE)).toContain(
      "<style>\n  html {\n    background-color: #f1f3f6;\n  }\n</style>",
    );
  });

  it("links the icons where Sanity wrote them, under /studio/static/", () => {
    const fixed = fixStudioPage(PAGE);
    expect(fixed).toContain('<link href="/studio/static/favicon.ico" rel="icon" sizes="any"/>');
    expect(fixed).toContain('<link href="/studio/static/manifest.webmanifest" rel="manifest"/>');
    expect(fixed).not.toContain('href="/static/');
  });

  it("leaves the Studio's own script, stylesheet and Sanity's API alone", () => {
    const fixed = fixStudioPage(PAGE);
    expect(fixed).toContain('src="/studio/static/sanity-B33KSvmD.js"');
    expect(fixed).toContain('href="/studio/static/sanity-QRT2B5HT.css"');
    expect(fixed).toContain('href="https://nqc5m5ls.api.sanity.io"');
    expect(fixed).toContain('<meta content="noindex" name="robots"/>');
  });

  it("fails when the bridge script is not there as written, so a change in Sanity is read", () => {
    expect(() => fixStudioPage(PAGE.replace(BRIDGE, ""))).toThrow("No bridge script");
    expect(() => fixStudioPage(PAGE.replace("bridge.js", "bridge.mjs"))).toThrow(
      "No bridge script",
    );
  });

  it("is the same page whether its icons were already right or not", () => {
    const right = PAGE.replaceAll('href="/static/', 'href="/studio/static/');
    expect(fixStudioPage(right)).toBe(fixStudioPage(PAGE));
  });
});

describe("studioPolicy", () => {
  it("reads the Studio's CSP from public/_headers, by directive", () => {
    expect(POLICY.get("font-src")).toEqual(["'self'", "https://design-system-static.sanity.io"]);
    expect(POLICY.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it("fails when public/_headers has no policy for /studio/*", () => {
    const site = HEADERS.slice(0, HEADERS.indexOf("/studio/*"));
    expect(() => studioPolicy(site)).toThrow("No Content-Security-Policy for /studio/*");
  });
});

describe("what the Studio's page loads, against its CSP", () => {
  it("finds nothing refused in the fixed page and its own files", () => {
    expect(check(fixStudioPage(PAGE))).toEqual([]);
  });

  it("reads the page's tags, its style, its stylesheet and its manifest", () => {
    expect(studioLoads(fixStudioPage(PAGE), read(FILES))).toEqual([
      ["img-src", "/studio/static/favicon.ico"],
      ["manifest-src", "/studio/static/manifest.webmanifest"],
      ["img-src", "/studio/static/favicon-96.png"],
      ["script-src", "/studio/static/sanity-B33KSvmD.js"],
      ["style-src", "/studio/static/sanity-QRT2B5HT.css"],
      ["font-src", "https://design-system-static.sanity.io/InterVariable-latin.woff2"],
      ["img-src", "data:image/svg+xml;base64,PHN2Zy8+"],
    ]);
  });

  it("refuses Sanity's page as it comes, so a strip that stops matching fails the build", () => {
    expect(check(PAGE.replaceAll('href="/static/', 'href="/studio/static/'))).toEqual([
      "script-src https://core.sanity-cdn.com/bridge.js",
      "font-src https://studio-static.sanity.io/Inter-Regular.woff2",
      "font-src https://studio-static.sanity.io/Inter-Black.woff2",
    ]);
  });

  const add = (tag: string) => fixStudioPage(PAGE).replace("</head>", `${tag}</head>`);

  it("refuses a script, a stylesheet or a picture from another origin", () => {
    expect(check(add('<script src="https://example.com/a.js"></script>'))).toEqual([
      "script-src https://example.com/a.js",
    ]);
    expect(check(add('<link rel="stylesheet" href="//example.com/a.css">'))).toEqual([
      "style-src //example.com/a.css",
    ]);
    expect(check(add('<img src="https://example.com/a.png">'))).toEqual([
      "img-src https://example.com/a.png",
    ]);
  });

  it("allows a picture from a host the policy names", () => {
    expect(check(add('<img src="https://cdn.sanity.io/images/a.png">'))).toEqual([]);
  });

  it("reads a preload by what it loads, and passes over a hint, which loads nothing", () => {
    expect(check(add('<link rel="preload" as="font" href="https://example.com/a.woff2">'))).toEqual(
      ["font-src https://example.com/a.woff2"],
    );
    expect(check(add('<link rel="preload" as="fetch" href="https://example.com/a">'))).toEqual([
      "default-src https://example.com/a",
    ]);
    expect(check(add('<link rel="preconnect" href="https://example.com">'))).toEqual([]);
    expect(check(add('<link rel="dns-prefetch" href="https://example.com">'))).toEqual([]);
  });

  it("holds any other link to default-src", () => {
    expect(check(add('<link rel="prefetch" href="https://example.com/a.js">'))).toEqual([
      "default-src https://example.com/a.js",
    ]);
  });

  it("passes over a link or a script with nothing to load", () => {
    expect(check(add('<script>1</script><link rel="icon">'))).toEqual([]);
  });

  it("refuses a face, a picture or an import its own stylesheet takes from another origin", () => {
    const css =
      '@import url("https://example.com/a.css") screen;@import "/studio/static/b.css";' +
      "@font-face{src:url('https://example.com/a.woff2')}.b{background:url( https://example.com/b.png )}";
    const files = { ...FILES, "/studio/static/sanity-QRT2B5HT.css": css };
    expect(check(fixStudioPage(PAGE), files)).toEqual([
      "style-src https://example.com/a.css",
      "font-src https://example.com/a.woff2",
      "img-src https://example.com/b.png",
    ]);
  });

  it("refuses an import it cannot read the address of, rather than pass it", () => {
    const files = {
      ...FILES,
      "/studio/static/sanity-QRT2B5HT.css": "@import https://example.com/a.css;",
    };
    expect(check(fixStudioPage(PAGE), files)).toEqual(["style-src https://example.com/a.css"]);
  });

  it("refuses an icon its manifest takes from another origin", () => {
    const files = {
      ...FILES,
      "/studio/static/manifest.webmanifest": JSON.stringify({
        icons: [{ src: "https://example.com/i.png" }],
      }),
    };
    expect(check(fixStudioPage(PAGE), files)).toEqual(["img-src https://example.com/i.png"]);
  });

  it("reads a manifest with no icons", () => {
    expect(
      check(fixStudioPage(PAGE), { ...FILES, "/studio/static/manifest.webmanifest": "{}" }),
    ).toEqual([]);
  });

  it("matches a wildcard host to its subdomains only, and a scheme source to its scheme", () => {
    const policy = new Map([
      ["default-src", ["'none'"]],
      ["img-src", ["https://*.sanity.io"]],
      ["font-src", ["https:"]],
    ]);
    const loads = [
      ["img-src", "https://cdn.sanity.io/a.png"],
      ["img-src", "https://a.b.sanity.io/a.png"],
      ["img-src", "https://sanity.io/a.png"],
      ["img-src", "https://evilsanity.io/a.png"],
      ["img-src", "http://cdn.sanity.io/a.png"],
      ["font-src", "https://example.com/a.woff2"],
      ["font-src", "http://example.com/a.woff2"],
      ["script-src", "/a.js"],
    ];
    expect(refused(policy, loads)).toEqual([
      "img-src https://sanity.io/a.png",
      "img-src https://evilsanity.io/a.png",
      "img-src http://cdn.sanity.io/a.png",
      "font-src http://example.com/a.woff2",
      "script-src /a.js",
    ]);
  });

  it("refuses everything under a policy with no default and no directive for it", () => {
    expect(refused(new Map(), [["img-src", "/a.png"]])).toEqual(["img-src /a.png"]);
  });
});

describe("the CLI", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "studio-page-"));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const run = (...args: string[]) =>
    spawnSync("node", [SCRIPT, ...args], { encoding: "utf8", cwd: dir, env: isolatedEnv() });

  /** The build's folder for the page: the page, its own files, and the headers beside. */
  const build = (folder: string, files = FILES) => {
    for (const [url, text] of Object.entries(files)) {
      const file = path.join(folder, url.replace(/^\/studio\//, ""));
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
    mkdirSync(path.join(dir, "public"), { recursive: true });
    writeFileSync(path.join(dir, "public", "_headers"), HEADERS);
    const file = path.join(folder, "index.html");
    writeFileSync(file, PAGE);
    return file;
  };

  it("rewrites the page in place", () => {
    const file = build(path.join(dir, "out"));
    const r = run("--file", file);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("Studio page fixed");
    expect(readFileSync(file, "utf8")).toBe(fixStudioPage(PAGE));
  });

  it("reads public/studio/index.html and public/_headers by default", () => {
    const file = build(path.join(dir, "public", "studio"));
    expect(run().status).toBe(0);
    expect(readFileSync(file, "utf8")).not.toContain("bridge.js");
  });

  it("reads the policy from --headers", () => {
    const file = build(path.join(dir, "out"));
    const headers = path.join(dir, "other");
    writeFileSync(headers, HEADERS.replace("https://design-system-static.sanity.io", ""));
    const r = run("--file", file, "--headers", headers);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("font-src https://design-system-static.sanity.io/");
  });

  it("fails the build, and leaves the page as it was, when it loads what the CSP refuses", () => {
    const css = "@font-face{src:url(https://example.com/a.woff2)}";
    const file = build(path.join(dir, "out"), {
      ...FILES,
      "/studio/static/sanity-QRT2B5HT.css": css,
    });
    const r = run("--file", file);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(
      "The Studio loads from origins its CSP refuses:\nfont-src https://example.com/a.woff2",
    );
    expect(readFileSync(file, "utf8")).toBe(PAGE);
  });

  it("fails the build, and leaves the page as it was, when Sanity's page changed", () => {
    const file = build(path.join(dir, "out"));
    const changed = PAGE.replace(BRIDGE, "");
    writeFileSync(file, changed);
    const r = run("--file", file);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("No bridge script");
    expect(readFileSync(file, "utf8")).toBe(changed);
  });

  it("refuses an argument it does not know", () => {
    const r = run("--nope");
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("Unknown argument: --nope");
  });
});
