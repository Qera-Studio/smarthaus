/**
 * @jest-environment node
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * The cursor is one brown dot everywhere, on the client's call, declared only in globals.scss:
 * a component's own cursor would win from its later cascade layer, so the check is on source.
 * The one exception (Shivanshu, 2026-12-13): HomeHero's `cursor: none` while the strip's label
 * shows in the pointer's place.
 */

const SRC = join(process.cwd(), "src");
const GLOBALS = join(SRC, "styles", "globals.scss");
const HERO = join(SRC, "components", "HomeHero", "HomeHero.module.scss");

/** The selector list of the rule whose body holds this index, comment lines dropped. */
function selectorsAt(css: string, at: number) {
  const open = css.lastIndexOf("{", at);
  return css
    .slice(css.lastIndexOf("}", open) + 1, open)
    .replace(/^\s*\/\/.*$/gm, "")
    .split(",")
    .map((s) => s.trim());
}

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

  // Shivanshu, 2026-12-21: a feature that turns linen under a pointer takes the dark dot back.
  it("gives a box that turns light under a pointer html's dark dot, in html's own rule", () => {
    const globals = readFileSync(GLOBALS, "utf8");
    const selectors = selectorsAt(globals, globals.indexOf("%2314110E"));
    expect(selectors).toEqual(["html", '[data-hover-ground="light"]:hover']);
  });

  it("every kind of control inherits the dot", () => {
    const globals = readFileSync(GLOBALS, "utf8");
    const selectors = selectorsAt(globals, globals.indexOf("cursor: inherit;"));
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
