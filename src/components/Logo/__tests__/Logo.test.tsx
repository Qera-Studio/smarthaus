import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { compile } from "sass";

import { aspectRatio, Logo, LogoDefs, VIEW_BOX } from "../Logo";
import { STRANDS } from "../strands";

/**
 * The lockup's sizing contract. --logo-ratio lives in Logo.module.scss, one
 * class per variant, since the strict CSP twin reports a style attribute
 * (2026-12-04). The numbers are written twice and held to one another here.
 */

const VARIANTS = Object.keys(VIEW_BOX) as (keyof typeof VIEW_BOX)[];
const css = compile(join(__dirname, "../Logo.module.scss")).css.replace(/\s+/g, " ");

describe("Logo", () => {
  it("draws each variant's own crop of the artwork", () => {
    for (const variant of VARIANTS) {
      const { container, unmount } = render(<Logo variant={variant} />);
      expect(container.querySelector("svg")).toHaveAttribute("viewBox", VIEW_BOX[variant]);
      unmount();
    }
  });

  it("carries no style attribute, for the strict CSP twin", () => {
    for (const variant of VARIANTS) {
      const { container, unmount } = render(<Logo variant={variant} size={24} />);
      expect(container.querySelector("svg")).not.toHaveAttribute("style");
      unmount();
    }
  });

  it("wears its variant's class, and any class it is given", () => {
    const { container } = render(<Logo variant="mark" className="brand" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveClass("mark");
    expect(svg).toHaveClass("brand");
  });

  it("wears only its variant's class when given none", () => {
    const { container } = render(<Logo />);
    expect(container.querySelector("svg")!.getAttribute("class")).toBe("full");
  });

  it("keeps the height attribute, the size without CSS, at 32 by default", () => {
    const { container, rerender } = render(<Logo />);
    expect(container.querySelector("svg")).toHaveAttribute("height", "32");
    rerender(<Logo size={19.2} />);
    expect(container.querySelector("svg")).toHaveAttribute("height", "19.2");
  });

  it("is hidden from assistive technology, named by the link around it", () => {
    const { container } = render(<Logo />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
  });
});

describe("one copy of the paths", () => {
  // Seven inline copies of the lockup were some 66KB of every page's HTML.
  const defs = () => render(<LogoDefs />).container;

  it("draws every variant through a <use> of the one lockup, in the text's colour", () => {
    for (const variant of VARIANTS) {
      const { container, unmount } = render(<Logo variant={variant} />);
      const svg = container.querySelector("svg")!;
      expect(svg).toHaveAttribute("fill", "currentColor");
      expect(svg.querySelector("path")).toBeNull();
      expect([...svg.children].map((child) => child.outerHTML)).toEqual([
        '<use href="#smarthaus-lockup"></use>',
      ]);
      unmount();
    }
  });

  it("keeps the lockup's paths, the mark's strands and the wordmark's five, in hidden defs", () => {
    const svg = defs().querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(svg).toHaveClass("visually-hidden");
    const lockup = svg.querySelector("defs > g#smarthaus-lockup")!;
    expect(lockup.querySelectorAll("path")).toHaveLength(STRANDS.length + 5);
    const mark = lockup.children[0]!;
    expect([...mark.querySelectorAll("path")].map((path) => path.getAttribute("d"))).toEqual(
      STRANDS.map((strand) => strand.d),
    );
  });

  it("gives no path a fill of its own, so each Logo's fill, or the footer's gradient, reaches it", () => {
    for (const path of defs().querySelectorAll("path")) expect(path).not.toHaveAttribute("fill");
  });
});

describe("the ratio, in Logo.module.scss", () => {
  it("is each variant's viewBox width over its height", () => {
    expect(aspectRatio("full")).toBe("1076.5 / 155");
    expect(aspectRatio("mark")).toBe("149.5 / 155");
    expect(aspectRatio("wordmark")).toBe("865.5 / 155");
  });

  it("is published for every variant as --logo-ratio, matching its viewBox", () => {
    for (const variant of VARIANTS) {
      expect(css).toContain(`.${variant} { --logo-ratio: ${aspectRatio(variant)}; }`);
    }
  });

  it("is the only thing the stylesheet sets, so sizing stays the consumer's", () => {
    const declarations = [...css.matchAll(/([\w-]+):\s*[^;{}]+;/g)].map((match) => match[1]);
    expect(new Set(declarations)).toEqual(new Set(["--logo-ratio"]));
  });

  it("sits in the components layer", () => {
    expect(readFileSync(join(__dirname, "../Logo.module.scss"), "utf8")).toMatch(
      /@layer components \{/,
    );
  });
});
