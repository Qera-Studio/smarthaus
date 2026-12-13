import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { Splash } from "../Splash";
import { SplashReady } from "../SplashReady";

describe("Splash", () => {
  it("renders the hooks the boot script drives, by stable id", () => {
    const { container } = render(<Splash />);
    expect(container.querySelector("#splash")).toBeInTheDocument();
    expect(container.querySelector("#splash-pct")).toHaveTextContent("0");
  });

  it("is hidden from assistive technology and holds nothing focusable", () => {
    const { container } = render(<Splash />);
    expect(container.querySelector("#splash")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector("a, button, input, [tabindex]")).toBeNull();
  });

  it("renders no script of its own: the boot script in <head> drives it", () => {
    const { container } = render(<Splash />);
    expect(container.querySelector("script")).toBeNull();
  });
});

describe("SplashReady", () => {
  const html = document.documentElement;
  beforeEach(() => html.removeAttribute("data-hydrated"));

  it("tells the boot script the page answers, once React has run its effects", () => {
    expect(html.hasAttribute("data-hydrated")).toBe(false);
    const { container } = render(<SplashReady />);
    expect(html.hasAttribute("data-hydrated")).toBe(true);
    expect(container).toBeEmptyDOMElement();
  });

  it("is part of the splash, so every page with one reports it", () => {
    render(<Splash />);
    expect(html.hasAttribute("data-hydrated")).toBe(true);
  });
});

describe("Splash.module.scss", () => {
  // jsdom applies no CSS; e2e/splash.spec.ts checks what a browser shows.
  const scss = readFileSync(join(__dirname, "..", "Splash.module.scss"), "utf8");

  it("is hidden by default and shown only while the boot script says so", () => {
    expect(scss).toMatch(/\.splash \{[\s\S]*?display: none;\s*position: fixed;/);
    expect(scss).toMatch(/html\[data-splash="show"\]\) \.splash,/);
    expect(scss).toMatch(/html\[data-splash="leaving"\]\) \.splash \{\s*display: grid;/);
  });

  it("shows only the ground until the page has taken longer than its grace", () => {
    expect(scss).toMatch(
      /\.centre,\s*\.track,\s*\.readout \{\s*opacity: 0;[\s\S]*?html\[data-splash-busy\]\) \{\s*\.centre,\s*\.track,\s*\.readout \{\s*opacity: 1;/,
    );
  });

  it("takes the homepage's dark ground there, so a fast load does not flash light", () => {
    expect(scss).toMatch(
      /html\[data-splash-ground="dark"\]\) \.splash \{\s*--splash-ground: var\(--brown-950\);/,
    );
    expect(scss).toMatch(/background-color: var\(--splash-ground\);/);
    for (const part of ["--splash-rule", "--splash-ink", "--splash-soft"]) {
      expect(scss).toMatch(new RegExp(`: var\\(${part}\\);`));
    }
  });

  it("draws the bar from the progress the script writes, not from a timer", () => {
    expect(scss).toMatch(/scale: var\(--splash-progress, 0\) 1;/);
    expect(scss).not.toMatch(/animation|@keyframes/);
  });
});
