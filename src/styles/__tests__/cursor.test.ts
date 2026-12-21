/**
 * @jest-environment node
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * The site's cursor is one brown dot, everywhere, on the client's call: never
 * hidden over controls (a `cursor: none` rule used to do that) and never the
 * hand or arrow a component stylesheet would otherwise set. globals.scss is
 * the only place a cursor is declared: html carries the dot, dark grounds
 * carry the light dot, and every control inherits.
 *
 * A drawn cursor replaced this for two days (2026-10-03 to 10-04): a dot
 * that turned into a square inverting what was behind it over controls. It
 * was removed at the client's call; the controls' own hover colours, one step
 * along the ramp, are the feedback instead. The 16px dot is the cursor.
 *
 * A component stylesheet setting its own cursor would silently win over that,
 * because components sit in a later cascade layer than the base rule. So the
 * check is on source: any cursor declaration outside globals.scss fails.
 *
 * One exception, on the client's call (Shivanshu, 2026-12-13, and one label
 * for the whole strip since 2026-12-21): over the hero strip the pointer is
 * hidden for as long as the strip's label shows in its place, over the gaps
 * between the cards too. HomeHero.module.scss declares that one
 * `cursor: none`, and nothing else.
 */

const SRC = join(process.cwd(), "src");
const GLOBALS = join(SRC, "styles", "globals.scss");
const HERO = join(SRC, "components", "HomeHero", "HomeHero.module.scss");

function walk(dir: string, match: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : walk(path, match);
    return match.test(name) ? [path] : [];
  });
}

// A declaration, not a comment: the property at the start of a line.
const DECLARATION = /^\s*cursor\s*:/m;

describe("the cursor is the dot everywhere", () => {
  it("no stylesheet but globals.scss declares a cursor, but the hero's for its label", () => {
    const offenders = walk(SRC, /\.s?css$/)
      .filter((file) => file !== GLOBALS && file !== HERO)
      .filter((file) => DECLARATION.test(readFileSync(file, "utf8")))
      .map((file) => relative(process.cwd(), file));
    expect(offenders).toEqual([]);
  });

  it("the hero's one cursor hides the pointer over its strip, only while its label shows", () => {
    const hero = readFileSync(HERO, "utf8");
    const values = [...hero.matchAll(/^\s*cursor\s*:\s*([^;]+);/gm)].map((m) => m[1]!.trim());
    expect(values).toEqual(["none"]);
    expect(hero).toMatch(/\.label\[data-on\]\s*\{[^}]*\+ \.strip\s*\{\s*cursor:\s*none;/);
  });

  it("globals.scss declares only the two dots and inherit", () => {
    const globals = readFileSync(GLOBALS, "utf8");
    const values = [...globals.matchAll(/^\s*cursor\s*:\s*([^;]+);/gm)].map((m) =>
      m[1]!.replace(/\s+/g, " ").trim(),
    );
    // html's dark dot, the dark grounds' light dot, and the controls' inherit.
    expect(values).toHaveLength(3);
    expect(values.filter((v) => v.includes("%2314110E"))).toHaveLength(1);
    expect(values.filter((v) => v.includes("%23F8F5F0"))).toHaveLength(1);
    expect(values).toContain("inherit");
    expect(globals).not.toMatch(/cursor\s*:\s*(none|pointer|default)\b/);
  });

  // Shivanshu, 2026-12-21: a solution page's feature turns linen under a
  // pointer, so it takes html's dark dot back while it is.
  it("gives a box that turns light under a pointer html's dark dot, in html's own rule", () => {
    const globals = readFileSync(GLOBALS, "utf8");
    const dark = globals.indexOf("%2314110E");
    const open = globals.lastIndexOf("{", dark);
    const selectors = globals
      .slice(globals.lastIndexOf("}", open) + 1, open)
      .replace(/^\s*\/\/.*$/gm, "")
      .split(",")
      .map((s) => s.trim());
    expect(selectors).toEqual(["html", '[data-hover-ground="light"]:hover']);
  });

  it("every kind of control inherits the dot", () => {
    const globals = readFileSync(GLOBALS, "utf8");
    // The selector list is everything between the rule before it and its own
    // opening brace, with comment lines dropped.
    const open = globals.lastIndexOf("{", globals.indexOf("cursor: inherit;"));
    const selectors = globals
      .slice(globals.lastIndexOf("}", open) + 1, open)
      .replace(/^\s*\/\/.*$/gm, "")
      .split(",")
      .map((s) => s.trim());
    for (const control of [
      "a",
      "button",
      '[role="button"]',
      "summary",
      "label",
      "select",
      "input",
      "textarea",
    ]) {
      expect(selectors).toContain(control);
    }
  });

  it("no component carries a data-cursor opt-in or opt-out", () => {
    const offenders = walk(SRC, /\.tsx?$/)
      .filter((file) => /data-cursor/.test(readFileSync(file, "utf8")))
      .map((file) => relative(process.cwd(), file));
    expect(offenders).toEqual([]);
  });

  it("scans real files, so an empty result means something", () => {
    // A walk that found nothing would pass the checks above vacuously.
    expect(walk(SRC, /\.s?css$/).length).toBeGreaterThan(10);
    expect(walk(SRC, /\.tsx?$/).length).toBeGreaterThan(10);
  });
});
