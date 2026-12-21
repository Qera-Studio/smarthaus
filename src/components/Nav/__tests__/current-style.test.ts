/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The current page's nav link carries aria-current="page" and no visual mark
 * (Shivanshu, 2026-09-28; docs/project-guide.md's 2.4.8 row). NavLink.test.tsx
 * pins the attribute; this pins that the stylesheet adds nothing for it.
 */
const scss = readFileSync(join(__dirname, "../Nav.module.scss"), "utf8");
const code = scss.replace(/\/\/[^\n]*/g, "");

describe("the current page in the nav", () => {
  it("has no rule of its own in the stylesheet", () => {
    expect(code).not.toMatch(/aria-current/);
  });

  it("draws no pseudo-element under a link", () => {
    expect(code).not.toMatch(/\.link[^{]*::after/);
  });

  it("says in the stylesheet why the mark is gone, where the next person looks", () => {
    expect(scss).toMatch(/aria-current="page" and nothing visual/);
  });
});
