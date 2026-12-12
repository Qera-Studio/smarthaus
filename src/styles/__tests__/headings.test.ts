import { compile, compileString } from "sass";
import { join } from "node:path";

/**
 * One heading system (Shivanshu, 2026-12-12): every heading is medium 500,
 * and its size, leading and tracking come from its role, never from the
 * component. Until then the tokens set sizes only, and the site drew its
 * headings in five weights, seven h2 combinations and mixed leading.
 */

const STYLES = join(process.cwd(), "src/styles");
const tokens = compile(join(STYLES, "globals.scss")).css;
const heading = (role: string) =>
  compileString(`@use "mixins" as *; .x { @include heading(${role}); }`, {
    loadPaths: [STYLES],
  }).css;

describe("the heading tokens", () => {
  it("set one weight, medium 500, for every role", () => {
    expect(tokens).toMatch(/--heading-weight:\s*500/);
  });

  it.each([
    ["page", /--heading-page:\s*var\(--type-h1\)/],
    ["section", /--heading-section:\s*var\(--type-h2\)/],
    ["group", /--heading-group:\s*clamp\(1\.25rem, 0\.75vw \+ 0\.875rem, 1\.5rem\)/],
    ["card", /--heading-card:\s*clamp\(1\.125rem, 0\.5vw \+ 0\.875rem, 1\.25rem\)/],
    ["minor", /--heading-minor:\s*clamp\(1rem, 0\.5vw \+ 0\.75rem, 1\.125rem\)/],
  ])("size the %s role", (_role, size) => {
    expect(tokens).toMatch(size);
  });
});

describe("heading($role)", () => {
  it.each(["page", "section"])("sets %s tight, drawn in by 2%", (role) => {
    const css = heading(role);
    expect(css).toMatch(new RegExp(`font-size:\\s*var\\(--heading-${role}\\)`));
    expect(css).toMatch(/font-weight:\s*var\(--heading-weight\)/);
    expect(css).toMatch(/line-height:\s*1\.1/);
    expect(css).toMatch(/letter-spacing:\s*-0\.02em/);
  });

  it.each(["group", "card", "minor"])("sets %s snug, drawn in by 1%", (role) => {
    const css = heading(role);
    expect(css).toMatch(new RegExp(`font-size:\\s*var\\(--heading-${role}\\)`));
    expect(css).toMatch(/font-weight:\s*var\(--heading-weight\)/);
    expect(css).toMatch(/line-height:\s*1\.25/);
    expect(css).toMatch(/letter-spacing:\s*-0\.01em/);
  });

  it("refuses a role it does not have", () => {
    expect(() => heading("hero")).toThrow(/the roles are page, section, group, card, minor/);
  });
});
