/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { budget, chunks, measure } from "../js-budget.mjs";
import { isolatedEnv } from "../test-support/isolated-env";

const REPO = join(__dirname, "..", "..");
const SCRIPT = join(REPO, "scripts", "js-budget.mjs");
const script = (name: string, extra = "") =>
  `<script src="/_next/static/chunks/${name}"${extra} async=""></script>`;
const matrix = (assertions: Record<string, unknown>[]) => ({
  ci: { assert: { assertMatrix: assertions.map((a) => ({ assertions: a })) } },
});

describe("the budget", () => {
  it("is lighthouserc.json's script size, the 640KB CLAUDE.md states", () => {
    const lighthouserc = JSON.parse(readFileSync(join(REPO, "lighthouserc.json"), "utf8"));
    expect(budget(lighthouserc)).toBe(640 * 1024);
  });

  it("is read from whichever group of the matrix holds it", () => {
    const size = ["error", { maxNumericValue: 1234 }];
    const config = matrix([
      { "categories:performance": [] },
      { "resource-summary:script:size": size },
    ]);
    expect(budget(config)).toBe(1234);
  });

  it.each([
    ["missing", matrix([{}])],
    [
      "named twice",
      matrix([
        { "resource-summary:script:size": ["error", { maxNumericValue: 1 }] },
        { "resource-summary:script:size": ["error", { maxNumericValue: 2 }] },
      ]),
    ],
  ])("throws when it is %s, rather than measure against nothing", (_, config) => {
    expect(() => budget(config)).toThrow("names the script budget once");
  });
});

describe("the chunks a page names", () => {
  it("are its script tags' and its flight data's, once each, in order", () => {
    const html =
      script("a.js") +
      script("b.js") +
      `<script>self.__next_f.push([1,"0:[\\"static/chunks/b.js\\",\\"static/chunks/c.js\\"]"])</script>` +
      script("a.js");
    expect(chunks(html)).toEqual(["a.js", "b.js", "c.js"]);
  });

  it.each([`noModule=""`, " nomodule", ` NOMODULE`])(
    "leave out what only a %s script loads",
    (attribute) => {
      expect(chunks(script("polyfill.js", ` ${attribute.trim()}`) + script("main.js"))).toEqual([
        "main.js",
      ]);
    },
  );

  it("leave out stylesheets, fonts and other folders", () => {
    const html = [
      '<link rel="stylesheet" href="/_next/static/chunks/a.css"/>',
      '<link rel="preload" href="/_next/static/media/f.woff2" as="font"/>',
      '<script src="/_next/static/abc/_buildManifest.js"></script>',
    ].join("");
    expect(chunks(html)).toEqual([]);
  });
});

describe("the measurement", () => {
  const html: Record<string, string> = {
    "index.html": script("shared.js") + script("home.js"),
    "about.html": script("shared.js"),
  };
  const raw: Record<string, number> = { "shared.js": 400, "home.js": 250 };

  it("is a page's chunks' raw sizes, summed, each read once", () => {
    const sizeOf = jest.fn((name: string) => raw[name]!);
    const rows = measure(["index.html", "about.html"], (f: string) => html[f]!, sizeOf, 1000);
    expect(rows).toEqual([
      { file: "index.html", files: 2, bytes: 650, over: false },
      { file: "about.html", files: 1, bytes: 400, over: false },
    ]);
    expect(sizeOf).toHaveBeenCalledTimes(2);
  });

  it("passes a page at the budget exactly, and marks one a byte over", () => {
    const rows = measure(
      ["index.html"],
      (f: string) => html[f]!,
      (n: string) => raw[n]!,
      650,
    );
    expect(rows[0]!.over).toBe(false);
    expect(
      measure(
        ["index.html"],
        (f: string) => html[f]!,
        (n: string) => raw[n]!,
        649,
      )[0]!.over,
    ).toBe(true);
  });
});

describe("the script, run on a build", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "js-budget-"));
    mkdirSync(join(root, ".next", "server", "app", "en"), { recursive: true });
    mkdirSync(join(root, ".next", "static", "chunks"), { recursive: true });
    writeFileSync(
      join(root, "lighthouserc.json"),
      JSON.stringify(
        matrix([{ "resource-summary:script:size": ["error", { maxNumericValue: 100 }] }]),
      ),
    );
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const build = (pages: Record<string, string>, files: Record<string, number>) => {
    for (const [page, body] of Object.entries(pages)) {
      writeFileSync(join(root, ".next", "server", "app", page), body);
    }
    for (const [name, bytes] of Object.entries(files)) {
      writeFileSync(join(root, ".next", "static", "chunks", name), "x".repeat(bytes));
    }
    return spawnSync("node", [SCRIPT, "--root", root], { encoding: "utf8", env: isolatedEnv() });
  };

  it("passes pages under the budget, and names each with its size", () => {
    const run = build(
      { "en/index.html": script("a.js") + script("b.js") },
      { "a.js": 60, "b.js": 40 },
    );
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/^ok\s+0\.1KB\s+en\/index\.html$/m);
    expect(run.stdout).toContain("budget: 0.1KB raw a page");
  });

  it("fails a page over it, raw, whatever it would compress to", () => {
    const run = build(
      { "en/index.html": script("a.js"), "en/about.html": script("b.js") },
      { "a.js": 101, "b.js": 10 },
    );
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^OVER .* en\/index\.html$/m);
    expect(run.stdout).toMatch(/^ok .* en\/about\.html$/m);
  });

  it("fails a build where no page names a chunk", () => {
    const run = build({ "en/index.html": "<html></html>" }, {});
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("no prerendered page names a chunk");
  });
});
