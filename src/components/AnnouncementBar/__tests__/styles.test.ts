import { compile } from "sass";
import { join } from "node:path";

// The contact bar's compiled stylesheet: its one-row and one-at-a-time layouts are pure CSS.

const compiled = compile(join(__dirname, "../AnnouncementBar.module.scss")).css;
const css = compiled.slice(compiled.indexOf("@layer components {"));

function rule(selector: string, within = css) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = within.match(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, "m"));
  if (!match?.[1]) throw new Error(`no rule for ${selector}`);
  return match[1];
}

const block = (query: string) => {
  const start = css.indexOf(`@media (${query})`);
  if (start === -1) throw new Error(`no ${query} block`);
  const end = css.indexOf("@media", start + 1);
  return css.slice(start, end === -1 ? undefined : end);
};
const wide = () => block("min-width: 768px");
const widest = () => block("min-width: 1024px");

describe("AnnouncementBar.module.scss", () => {
  test("everything is in the components layer", () => {
    expect(css.trimStart().startsWith("@layer components")).toBe(true);
    expect(css.match(/@layer\s+\w+/g)).toEqual(["@layer components"]);
  });

  test("brown-100 text at 70% on a brown-900 ground", () => {
    const bar = rule(".bar");
    expect(bar).toMatch(/background-color:\s*var\(--brown-900\)/);
    expect(bar).toMatch(
      /(?:^|;)\s*color:\s*color-mix\(in srgb, var\(--brown-100\) 70%, transparent\)/,
    );
  });

  test("is exactly the height the homepage hero subtracts", () => {
    expect(rule(".bar")).toMatch(/min-block-size:\s*var\(--announce-block-size\)/);
  });

  test("runs edge to edge, out of body's guttered column", () => {
    expect(rule(".bar")).toMatch(/margin-inline:\s*calc\(50% - 50vw\)/);
  });

  describe("below md", () => {
    test("is arrow, one item, arrow", () => {
      const scroller = rule(".scroller");
      expect(scroller).toMatch(/display:\s*grid/);
      expect(scroller).toMatch(/grid-template-columns:\s*auto 1fr auto/);
    });

    test("swipes natively, one whole item at a time", () => {
      const viewport = rule(".viewport");
      expect(viewport).toMatch(/overflow-x:\s*auto/);
      expect(viewport).toMatch(/scroll-snap-type:\s*x mandatory/);
      expect(viewport).toMatch(/scrollbar-width:\s*none/);
      const item = rule(".item");
      expect(item).toMatch(/flex:\s*0 0 100%/);
      expect(item).toMatch(/scroll-snap-align:\s*center/);
    });

    // 32px by 44px since 2026-12-23 (36px from 2026-12-20): the line between them, with the new
    // number, needed the room; AA asks 24px (2.5.8).
    test("the arrows are a touch target, narrowed for the line between them", () => {
      const arrow = rule(".arrow");
      expect(arrow).toMatch(/inline-size:\s*2rem/);
      expect(arrow).toMatch(/block-size:\s*var\(--size-touch-target\)/);
    });

    // Wrapped, a number split on a narrow Arabic phone and the bar outgrew its height (row 178).
    test("keeps each item on one line", () => {
      expect(rule(".item")).toMatch(/white-space:\s*nowrap/);
    });

    test("on the narrowest phones sets that line at 12px, the arrows still over 24px", () => {
      const at = css.indexOf("@media (max-width: 22rem)");
      expect(at).toBeGreaterThan(-1);
      const narrow = css.slice(at, css.indexOf("@media", at + 1));
      expect(narrow).toMatch(/\.item\s*\{\s*font-size:\s*0\.75rem/);
      expect(narrow).toMatch(/\.arrow\s*\{\s*inline-size:\s*1\.75rem/);
    });
  });

  describe("from md", () => {
    test("hides the arrows and lets every item show", () => {
      expect(rule(".arrow", wide())).toMatch(/display:\s*none/);
      expect(rule(".viewport", wide())).toMatch(/overflow:\s*visible/);
      expect(rule(".item", wide())).toMatch(/flex:\s*none/);
    });

    test("centres the row", () => {
      expect(rule(".items", wide())).toMatch(/justify-content:\s*center/);
    });

    test("splits the items by a rule that AT does not read", () => {
      expect(rule(".item + .item::before", wide())).toMatch(/content:\s*"\|"\s*\/\s*""/);
    });

    // 2026-12-23: at 768 the English row and the language link filled the screen to the pixel.
    test("stands the rules 16px from the items until lg, and 24px from it", () => {
      expect(rule(".items", wide())).toMatch(/gap:\s*16px/);
      expect(rule(".item + .item::before", wide())).toMatch(/margin-inline-end:\s*16px/);
      expect(rule(".items", widest())).toMatch(/gap:\s*24px/);
      expect(rule(".item + .item::before", widest())).toMatch(/margin-inline-end:\s*24px/);
    });

    test("in English only: Arabic's lines are too long for the row until lg", () => {
      const selectors = [...wide().matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1]!.trim());
      expect(selectors.length).toBeGreaterThanOrEqual(8);
      for (const selector of selectors)
        expect(selector.startsWith(":where(:root:not(:lang(ar))) ")).toBe(true);
    });
  });

  describe("from lg", () => {
    test("is the same row in both languages, its rules further apart than a tablet's", () => {
      const strip = (css: string) =>
        css.replace(/^@media[^{]*\{/, "").replaceAll(":where(:root:not(:lang(ar))) ", "");
      expect(strip(widest())).toBe(strip(wide()).replaceAll(": 16px", ": 24px"));
      expect(widest()).not.toMatch(/:lang/);
    });
  });

  test("links and arrows lighten on hover and draw a focus ring", () => {
    expect(css).toMatch(/\.link:hover\s*\{\s*color:\s*var\(--brown-100\)/);
    expect(css).toMatch(/\.arrow:hover\s*\{\s*color:\s*var\(--brown-100\)/);
    expect(css).toMatch(/\.link:focus-visible/);
    expect(css).toMatch(/\.arrow:focus-visible/);
  });

  test("draws no bullets", () => {
    expect(rule(".items")).toMatch(/list-style:\s*none/);
  });

  test("logical properties only, no !important", () => {
    expect(css).not.toMatch(/(?:^|[\s;{])(?:padding|margin)-(?:left|right|top|bottom)\s*:/m);
    expect(css).not.toMatch(/!important/);
  });

  describe("the homepage opening", () => {
    const motion = () => {
      const start = css.indexOf("@media (prefers-reduced-motion: no-preference)");
      if (start === -1) throw new Error("no motion block");
      return css.slice(start);
    };
    const intro = (on: string) => rule(`:where(:root[data-intro]${on}) .bar`, motion());

    test("fades in with the nav, only on the homepage while data-intro is set", () => {
      const arrive = intro(":has([data-hero])");
      expect(arrive).toMatch(/animation-name:\s*bar-in/);
      expect(arrive).toMatch(/animation-delay:\s*var\(--intro-together\)/);
      expect(arrive).toMatch(/animation-duration:\s*var\(--intro-duration\)/);
      expect(arrive).toMatch(/animation-fill-mode:\s*both/);
      expect(css.match(/animation-name:\s*bar-in/g)).toHaveLength(1);
    });

    test("only fades: a band at the top that moved would move the page", () => {
      expect(css).toMatch(/@keyframes bar-in\s*\{\s*from\s*\{\s*opacity:\s*0;?\s*\}\s*\}/);
    });

    test("waits while the splash covers the page, or a seen tab's HTML is still coming in", () => {
      expect(intro(":is([data-splash=show], [data-splash=parsing])")).toMatch(
        /animation-play-state:\s*paused/,
      );
    });
  });
});
