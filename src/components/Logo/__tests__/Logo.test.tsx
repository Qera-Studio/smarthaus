import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { compile } from "sass";

import { aspectRatio, Logo, VIEW_BOX } from "../Logo";

/**
 * The lockup's sizing contract. The ratio a stylesheet reads, --logo-ratio,
 * lives in Logo.module.scss, one class per variant, since a style attribute
 * is reported by the strict CSP twin (2026-12-04). So the numbers are written
 * twice, here held to one another: change a viewBox and this fails until the
 * stylesheet follows.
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
