import { compile } from "sass";
import { join } from "node:path";

// The reset styles what the site renders and nothing more. It took the markers
// off any list marked role="list", which nothing renders, so the rule never
// matched (the dead-CSS scan, 2026-12-22). A list that drops its markers says
// so in its own module.
const css = compile(join(process.cwd(), "src/styles/globals.scss")).css;

describe("the reset", () => {
  it("styles no list by its role", () => {
    expect(css).not.toMatch(/\[role=["']?list["']?\]/);
  });
});
