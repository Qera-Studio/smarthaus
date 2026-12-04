/**
 * @jest-environment node
 */
import { randomBytes } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { BUDGET_GZIP_BYTES, gzipped, measure, pages, stylesheets } from "../css-budget.mjs";

/**
 * The CSS budget check (scripts/css-budget.mjs): what it reads from a page,
 * what it counts, and when it fails. The figure itself is held to the
 * register by src/__tests__/docs-consistency.test.ts.
 */

const link = (href: string) => `<link rel="stylesheet" href="${href}" data-precedence="next"/>`;

describe("the stylesheets a page links", () => {
  it("are its /_next/static .css links, in order", () => {
    const html = link("/_next/static/chunks/a.css") + link("/_next/static/chunks/b.css");
    expect(stylesheets(html)).toEqual(["/_next/static/chunks/a.css", "/_next/static/chunks/b.css"]);
  });

  it("are counted once each, however often linked", () => {
    const html = link("/_next/static/chunks/a.css").repeat(3);
    expect(stylesheets(html)).toEqual(["/_next/static/chunks/a.css"]);
  });

  it("leave out preloads, fonts and anything not ours", () => {
    const html = [
      '<link rel="preload" href="/_next/static/chunks/a.css" as="style"/>',
      '<link rel="preload" href="/_next/static/media/f.woff2" as="font"/>',
      link("https://example.com/x.css"),
      '<link rel="stylesheet" href="/_next/static/chunks/c.js"/>',
    ].join("");
    expect(stylesheets(html)).toEqual([]);
  });

  it("are found with the attributes in any order", () => {
    const html =
      '<link data-precedence="next" href="/_next/static/chunks/z.css" rel="stylesheet"/>';
    expect(stylesheets(html)).toEqual(["/_next/static/chunks/z.css"]);
  });
});

describe("the prerendered pages", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "css-budget-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("are every .html file, in folders too, and nothing else", () => {
    mkdirSync(join(dir, "solutions"));
    writeFileSync(join(dir, "index.html"), "");
    writeFileSync(join(dir, "index.rsc"), "");
    writeFileSync(join(dir, "solutions", "cameras.html"), "");
    expect(pages(dir).toSorted()).toEqual(
      [join(dir, "index.html"), join(dir, "solutions", "cameras.html")].toSorted(),
    );
  });
});

describe("the measurement", () => {
  const files: Record<string, Buffer> = {
    "/_next/static/chunks/shared.css": Buffer.from(".a{color:red}".repeat(50)),
    "/_next/static/chunks/home.css": Buffer.from(".b{color:blue}".repeat(80)),
  };
  const html: Record<string, string> = {
    "index.html": link("/_next/static/chunks/shared.css") + link("/_next/static/chunks/home.css"),
    "about.html": link("/_next/static/chunks/shared.css"),
  };

  it("is a page's stylesheets, gzipped and summed", () => {
    const { rows } = measure(
      ["index.html", "about.html"],
      (f: string) => html[f]!,
      (h: string) => files[h]!,
    );
    const shared = gzipSync(files["/_next/static/chunks/shared.css"]!, { level: 6 }).length;
    const home = gzipSync(files["/_next/static/chunks/home.css"]!, { level: 6 }).length;
    expect(rows).toEqual([
      { file: "index.html", files: 2, bytes: shared + home, over: false },
      { file: "about.html", files: 1, bytes: shared, over: false },
    ]);
  });

  it("counts each file once for the site, however many pages link it", () => {
    const { site } = measure(
      ["index.html", "about.html"],
      (f: string) => html[f]!,
      (h: string) => files[h]!,
    );
    expect(site).toBe(
      gzipped(files["/_next/static/chunks/shared.css"]!) +
        gzipped(files["/_next/static/chunks/home.css"]!),
    );
  });

  it("reads each file once", () => {
    const read = jest.fn((h: string) => files[h]!);
    measure(["index.html", "about.html"], (f: string) => html[f]!, read);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("marks a page over the budget, and the site over it", () => {
    // Random bytes do not compress, so gzipped they stay past the budget.
    const big = randomBytes(BUDGET_GZIP_BYTES + 64);
    const { rows, siteOver } = measure(
      ["big.html"],
      () => link("/_next/static/chunks/big.css"),
      () => big,
    );
    expect(rows[0]!.bytes).toBeGreaterThan(BUDGET_GZIP_BYTES);
    expect(rows[0]!.over).toBe(true);
    expect(siteOver).toBe(true);
  });

  it("passes a page with no stylesheet at nought", () => {
    const { rows, site, siteOver } = measure(
      ["e.html"],
      () => "<html></html>",
      () => Buffer.from(""),
    );
    expect(rows).toEqual([{ file: "e.html", files: 0, bytes: 0, over: false }]);
    expect(site).toBe(0);
    expect(siteOver).toBe(false);
  });
});

describe("the budget", () => {
  it("is 40KB gzipped, the register's", () => {
    expect(BUDGET_GZIP_BYTES).toBe(40 * 1024);
  });
});
