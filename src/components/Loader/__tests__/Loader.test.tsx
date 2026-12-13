import { render, screen } from "@testing-library/react";
import { join } from "node:path";
import { compile } from "sass";

import { Loader } from "../Loader";
import { Splash } from "../Splash";

/**
 * The loader in the server HTML carries no style attribute, which the strict
 * CSP twin reports (2026-12-04): each strand's place in the sequence is an
 * attribute the stylesheet reads, and the splash sets the size from its own
 * stylesheet. Only /loader-preview, which tunes size and speed, still passes
 * them inline.
 */

const css = (file: string) => compile(join(__dirname, "..", file)).css.replace(/\s+/g, " ");

describe("Loader", () => {
  it("carries no style attribute anywhere when given no size or speed", () => {
    const { container } = render(<Loader />);
    expect(container.querySelector("[style]")).toBeNull();
  });

  it("gives each strand's window its step: the centre, then the inner pair, then the outer", () => {
    const { container } = render(<Loader />);
    const steps = [...container.querySelectorAll("rect[data-step]")].map((rect) =>
      rect.getAttribute("data-step"),
    );
    expect(steps).toHaveLength(5);
    expect(steps.toSorted()).toEqual(["0", "1", "1", "2", "2"]);
  });

  it("takes a size and a speed inline for the preview page, and only those", () => {
    const { container } = render(<Loader size={140} cycleSeconds={4} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.getPropertyValue("--loader-size")).toBe("140px");
    expect(root.style.getPropertyValue("--loader-cycle")).toBe("4s");
  });

  it("sets only what it is given", () => {
    const { container, rerender } = render(<Loader size={140} />);
    const root = () => container.firstElementChild as HTMLElement;
    expect(root().style.getPropertyValue("--loader-cycle")).toBe("");
    rerender(<Loader cycleSeconds={10} />);
    expect(root().style.getPropertyValue("--loader-size")).toBe("");
    expect(root().style.getPropertyValue("--loader-cycle")).toBe("10s");
  });

  it("announces its label, and Loading when given none", () => {
    const { rerender } = render(<Loader />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    rerender(<Loader label="Opening" />);
    expect(screen.getByRole("status")).toHaveTextContent("Opening");
  });
});

describe("Loader.module.scss", () => {
  const loader = css("Loader.module.scss");

  it("reads a strand's step from its attribute, the centre's 0 by default", () => {
    expect(loader).toContain('.window[data-step="1"] { --step: 1; }');
    expect(loader).toContain('.window[data-step="2"] { --step: 2; }');
    expect(loader).toContain("var(--step, 0)");
  });

  it("does not declare its size, so a parent can, falling back to 64px", () => {
    expect(loader).not.toMatch(/--loader-size:/);
    expect(loader).toContain("inline-size: var(--loader-size, 64px);");
    expect(loader).toContain("block-size: calc(var(--loader-size, 64px) * 155 / 149.5);");
  });
});

describe("the splash's loader", () => {
  it("is 96px wide, from the splash's stylesheet, with no style attribute", () => {
    const { container } = render(<Splash />);
    expect(container.querySelector("[style]")).toBeNull();
    expect(css("Splash.module.scss")).toMatch(/\.centre \{ --loader-size: 96px;/);
  });
});
