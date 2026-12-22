import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// A style attribute in the server HTML is a violation for the strict CSP twin (`style-src`
// without 'unsafe-inline'); all moved to stylesheets on 2026-12-04. One component takes one
// only when a caller asks for a value the stylesheet cannot know: RollingText's stagger.
// Styles set from a script are not in the HTML, so not counted.

const SRC = join(__dirname, "..");
const ASKED_ONLY = ["src/components/RollingText/RollingText.tsx"];

function components(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : components(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

const withStyle = components(SRC)
  .filter((file) => /style=\{|style: \{/.test(readFileSync(file, "utf8")))
  .map((file) => relative(join(SRC, ".."), file));

describe("style attributes in the server HTML", () => {
  it("are written by no component but the one that takes one when asked", () => {
    expect(withStyle.toSorted()).toEqual(ASKED_ONLY);
  });

  it("are never asked of it by a page or a component", () => {
    const callers = components(SRC).filter((file) => !ASKED_ONLY.some((own) => file.endsWith(own)));
    for (const file of callers) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toMatch(/<RollingText[^>]*\bstagger=/);
    }
  });
});
