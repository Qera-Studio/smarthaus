import { compile } from "sass";
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * The tokens' custom properties are emitted once, by globals.scss. Every
 * module `@use`s _variables.scss for its Sass values and its layer order, and
 * until 2026-12-04 that put a 3KB copy of every token in 10 of 14 stylesheets.
 * And Next preloads the 404 and global error pages' stylesheets on every page,
 * so a stylesheet of their own drew an unused-preload warning everywhere.
 */

const SRC = join(process.cwd(), "src");
// Finder duplicates ("name 2.module.scss") are not the project's.
const modules = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : modules(path);
    return entry.name.endsWith(".module.scss") && !/ \d+\.module\.scss$/.test(entry.name)
      ? [path]
      : [];
  });

const definitions = (css: string) => css.match(/--brown-950\s*:/g)?.length ?? 0;

describe("the tokens", () => {
  it("are defined once, by globals.scss", () => {
    expect(definitions(compile(join(SRC, "styles/globals.scss")).css)).toBe(1);
  });

  it.each(modules(SRC).map((path) => [relative(SRC, path), path]))(
    "are not repeated by %s",
    (_name, path) => {
      const css = compile(path).css;
      expect(definitions(css)).toBe(0);
      // It still opens with the layer order, which _variables.scss emits.
      expect(css.trimStart()).toMatch(/^@layer reset, base, components, blocks, utilities;/);
    },
  );
});

describe("the form tokens (checklist 86)", () => {
  const css = () => compile(join(SRC, "styles/globals.scss")).css;

  it("set form text at 16px, the least a phone will not zoom into", () => {
    expect(css()).toMatch(/--type-field:\s*1rem;/);
  });

  it("set the least a control may measure at WCAG 2.5.8's 24px", () => {
    expect(css()).toMatch(/--size-target-min:\s*24px;/);
  });

  // Every field, wherever it is: one size in one place.
  it.each([
    "app/[lang]/contact/page.module.scss",
    "components/Footer/Footer.module.scss",
    "components/HomeHero/HomeHero.module.scss",
    "components/Blog/Blog.module.scss",
    "components/ChatBox/ChatBox.module.scss",
  ])("are what %s sets its fields in", (path) => {
    expect(compile(join(SRC, path)).css).toMatch(/font-size:\s*var\(--type-field\)/);
  });
});

describe("the error pages", () => {
  it("have no stylesheet of their own for Next to preload on every page", () => {
    expect(existsSync(join(SRC, "app/[lang]/not-found.module.scss"))).toBe(false);
    expect(existsSync(join(SRC, "app/global-error.module.scss"))).toBe(false);
  });
});
