import { compile } from "sass";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * The tokens are emitted once, by globals.scss: until 2026-12-04 every module's `@use` of
 * _variables.scss copied 3KB of them. Next preloads the error pages' stylesheets on every page.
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

// A token nothing reads is sent for nothing (17 were, 2026-12-21); one read but never set
// silently drops its whole declaration.
describe("the tokens and what reads them", () => {
  const sheets = [join(SRC, "styles/globals.scss"), ...modules(SRC)]
    .map((path) => compile(path).css.replace(/\/\*[\s\S]*?\*\//g, ""))
    .join("\n");
  const code = (readdirSync(SRC, { recursive: true }) as string[])
    .filter((name) => /\.tsx?$/.test(name) && !name.includes("__tests__"))
    .map((name) => readFileSync(join(SRC, name), "utf8"))
    .join("\n");
  const tokens = [
    ...readFileSync(join(SRC, "styles/_tokens.scss"), "utf8").matchAll(/^\s*(--[\w-]+):/gm),
  ].map(([, name]) => name!);

  it("are found in the file, so the checks below never pass on nothing", () => {
    expect(tokens.length).toBeGreaterThan(80);
    expect(tokens).toContain("--color-text-primary");
  });

  it("have a stylesheet or a script that reads each token", () => {
    const unread = tokens.filter(
      (name) => !new RegExp(`var\\(\\s*${name}[\\s,)]`).test(sheets) && !code.includes(name),
    );
    expect(unread).toEqual([]);
  });

  it("have a value for every property read with no fallback", () => {
    const set = new Set(
      [...sheets.matchAll(/(--[\w-]+)\s*:/g), ...code.matchAll(/(--[\w-]+)/g)].map(([, n]) => n),
    );
    const read = [...sheets.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map(([, name]) => name!);
    expect([...new Set(read)].filter((name) => !set.has(name))).toEqual([]);
  });
});

// A shorthand holding var() is dropped whole when one token is missing, so its colour, time or
// curve goes in a longhand (AGENTS.md, SCSS conventions). `background-color` and the like are
// longhands, and a custom property's value is not a declaration of these.
const SHORTHAND =
  /(?:^|[;{\s])((?:font|background|transition|animation|outline|grid-area|border(?:-(?:block|inline)(?:-(?:start|end))?|-(?:top|right|bottom|left))?)\s*:[^;{}]*var\([^;{}]*)/g;
const varShorthands = (css: string) => [...css.matchAll(SHORTHAND)].map(([, found]) => found!);

describe("var() in a shorthand", () => {
  it.each(
    [join(SRC, "styles/globals.scss"), ...modules(SRC)].map((path) => [relative(SRC, path), path]),
  )("is never written, so no missing token drops a whole declaration: %s", (_name, path) => {
    expect(varShorthands(compile(path).css)).toEqual([]);
  });

  it("would catch one", () => {
    expect(varShorthands(".a{outline:2px solid var(--x)}")).toEqual(["outline:2px solid var(--x)"]);
    expect(varShorthands(".a{border-block-start:var(--rule)}")).toHaveLength(1);
    expect(varShorthands(".a{animation:spin var(--duration-fast)}")).toHaveLength(1);
    expect(varShorthands(".a{outline:2px solid;outline-color:var(--x)}")).toEqual([]);
    expect(
      varShorthands(".a{background-color:var(--x);--glass-border:1px solid var(--x)}"),
    ).toEqual([]);
  });
});
