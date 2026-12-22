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

// The house rules below read globals.scss and every module, as [path from src, path].
const STYLESHEETS = [join(SRC, "styles/globals.scss"), ...modules(SRC)].map(
  (path) => [relative(SRC, path), path] as const,
);

describe("the stylesheets the house rules read", () => {
  it("are globals.scss and every module, the chat box's, the cookie card's and the pages' among them", () => {
    const names = STYLESHEETS.map(([name]) => name);
    for (const name of [
      "styles/globals.scss",
      "components/ChatBox/ChatBox.module.scss",
      "components/Consent/Consent.module.scss",
      "app/[lang]/visit/page.module.scss",
    ])
      expect(names).toContain(name);
    expect(names.length).toBeGreaterThan(39);
  });
});

// A shorthand holding var() is dropped whole when one token is missing, so its colour, time or
// curve goes in a longhand (AGENTS.md, SCSS conventions). `background-color` and the like are
// longhands, and a custom property's value is not a declaration of these.
const SHORTHAND =
  /(?:^|[;{\s])((?:font|background|transition|animation|outline|grid-area|border(?:-(?:block|inline)(?:-(?:start|end))?|-(?:top|right|bottom|left))?)\s*:[^;{}]*var\([^;{}]*)/g;
const varShorthands = (css: string) => [...css.matchAll(SHORTHAND)].map(([, found]) => found!);

describe("var() in a shorthand", () => {
  it.each(STYLESHEETS)(
    "is never written, so no missing token drops a whole declaration: %s",
    (_name, path) => {
      expect(varShorthands(compile(path).css)).toEqual([]);
    },
  );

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

// AGENTS.md, SCSS conventions: no ID selectors, and 0,3,0 at most, so a later rule of three
// classes can always win. Counted by hand from the selector text: no parser is a dependency.
type Weight = [number, number, number];
const heavier = (a: Weight, b: Weight) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** A selector list's members, split at the commas outside brackets. */
function members(list: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === "(") depth++;
    else if (list[i] === ")") depth--;
    else if (list[i] === "," && depth === 0) {
      found.push(list.slice(from, i));
      from = i + 1;
    }
  }
  return [...found, list.slice(from)].map((one) => one.trim()).filter(Boolean);
}

const nameEnd = (text: string, i: number) => {
  while (i < text.length && /[\w\\-]/.test(text[i]!)) i += text[i] === "\\" ? 2 : 1;
  return i;
};
const closing = (text: string, i: number) => {
  for (let depth = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i + 1;
  }
  return text.length;
};
const heaviest = (list: string): Weight =>
  members(list)
    .map(weight)
    .reduce((most, one) => (heavier(one, most) > 0 ? one : most), [0, 0, 0] as Weight);

/** A complex selector's specificity, with :where() as nothing and CSS Modules' :global() as its argument. */
function weight(selector: string): Weight {
  const total: Weight = [0, 0, 0];
  const add = ([ids, classes, types]: Weight) => {
    total[0] += ids;
    total[1] += classes;
    total[2] += types;
  };
  for (let i = 0; i < selector.length;) {
    const at = selector[i]!;
    if (at === "#") {
      total[0]++;
      i = nameEnd(selector, i + 1);
    } else if (at === ".") {
      total[1]++;
      i = nameEnd(selector, i + 1);
    } else if (at === "[") {
      total[1]++;
      i = selector.indexOf("]", i) + 1;
    } else if (at === ":" && selector[i + 1] === ":") {
      total[2]++;
      i = nameEnd(selector, i + 2);
      if (selector[i] === "(") i = closing(selector, i);
    } else if (at === ":") {
      const end = nameEnd(selector, i + 1);
      const name = selector.slice(i + 1, end).toLowerCase();
      const to = selector[end] === "(" ? closing(selector, end) : end;
      const argument = selector.slice(end + 1, to - 1);
      i = to;
      if (name === "where") continue;
      if (["is", "not", "has", "global"].includes(name)) add(heaviest(argument));
      else if (["before", "after", "first-line", "first-letter"].includes(name)) total[2]++;
      else {
        total[1]++;
        const of = /^nth-(last-)?child$/.test(name) && argument.match(/\bof\s+([\s\S]*)$/);
        if (of) add(heaviest(of[1]!));
      }
    } else if (/[a-zA-Z_]/.test(at)) {
      total[2]++;
      i = nameEnd(selector, i);
    } else i++;
  }
  return total;
}

/** Every rule's selectors, keyframes' steps aside. Strings go first, so a brace in one is not read. */
function selectors(css: string): string[] {
  let text = css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
  for (let found; (found = /@(?:-webkit-)?keyframes[^{]*\{/.exec(text));) {
    const start = found.index + found[0].length - 1;
    let end = start;
    for (let depth = 0; end < text.length; end++) {
      if (text[end] === "{") depth++;
      else if (text[end] === "}" && --depth === 0) break;
    }
    text = text.slice(0, found.index) + text.slice(end + 1);
  }
  return [...text.matchAll(/(?:^|[{};])\s*([^{};@\s][^{};]*)\{/g)].flatMap(([, list]) =>
    members(list!),
  );
}

// Selectors a type or a pseudo-element takes one past 0,3,0, to 0,3,1: exactly this many in
// each stylesheet (2026-12-22), so a new one fails, and one put right lowers its number here.
const AT_031: Readonly<Record<string, number>> = {
  "components/Blog/Blog.module.scss": 4,
  "components/ChatBox/ChatBox.module.scss": 1,
  "components/Hardware/Hardware.module.scss": 2,
  "components/LegalPage/LegalPage.module.scss": 1,
  "components/Nav/Nav.module.scss": 2,
  "components/PricingTiers/PricingTiers.module.scss": 2,
  "components/ProcessCards/ProcessCards.module.scss": 2,
  "components/Stats/Stats.module.scss": 1,
  "styles/globals.scss": 10,
};

describe("a selector's weight", () => {
  it.each(STYLESHEETS)("has no ID and at most three classes in a row: %s", (name, path) => {
    const weights = selectors(compile(path).css).map((one) => [one, weight(one)] as const);
    expect(weights.filter(([, [ids, classes]]) => ids > 0 || classes > 3)).toEqual([]);
    const at031 = weights.filter(([, [, classes, types]]) => classes === 3 && types > 0);
    expect(at031.length).toBe(AT_031[name] ?? 0);
  });

  it("counts every list it is told about", () => {
    for (const name of Object.keys(AT_031)) expect(STYLESHEETS.map(([one]) => one)).toContain(name);
  });

  it("would catch one", () => {
    expect(weight(".a .b .c .d")).toEqual([0, 4, 0]);
    expect(weight("#nav .a")).toEqual([1, 1, 0]);
    expect(weight(":where(.a .b .c .d) .e")).toEqual([0, 1, 0]);
    expect(weight(".a:is(.b, .c .d)")).toEqual([0, 3, 0]);
    expect(weight(".a:not(:focus-visible)::before")).toEqual([0, 2, 1]);
    expect(weight(":global(body):has([data-hero]) .a")).toEqual([0, 2, 1]);
    expect(weight("li:nth-child(2 of .a)")).toEqual([0, 2, 1]);
    expect(selectors('.a, .b[data-x="{,}"] { x: y } @keyframes k { from { x: y } }')).toEqual([
      ".a",
      '.b[data-x=""]',
    ]);
  });
});
