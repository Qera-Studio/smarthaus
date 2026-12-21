import { screen, within } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { VISIT_PAGE } from "../../../../sanity/seed/visit-page";
import { Process } from "../Process";
import { renderServer } from "../../../__tests__/helpers/server";

const PROCESS_PAGES = VISIT_PAGE.process.pages;

const dir = join(__dirname, "..");

/** The sheets: the section's own list's items, not the intro's index. */
function sheets() {
  const list = screen.getByRole("heading", { level: 2 }).closest("section")!.querySelector("ol")!;
  return Array.from(list.children) as HTMLElement[];
}

describe("Process", () => {
  it("is a region named by its own heading", async () => {
    await renderServer(<Process />);
    const heading = screen.getByRole("heading", { level: 2, name: "How a job runs" });
    expect(heading).toHaveAttribute("id", "our-process");
    expect(heading.closest("section")).toHaveAttribute("aria-labelledby", "our-process");
    expect(heading.closest("section")).toHaveAttribute("data-process", "");
  });

  it("renders one sheet per page, in order", async () => {
    await renderServer(<Process />);
    expect(sheets()).toHaveLength(PROCESS_PAGES.length);
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(PROCESS_PAGES.map((page) => page.title));
  });

  it("puts the section's title on the first sheet, in the slot the steps use", async () => {
    await renderServer(<Process />);
    const [intro, ...steps] = sheets();
    expect(within(intro!).getByRole("heading", { level: 2 })).toHaveTextContent("How a job runs");
    expect(within(intro!).queryByText(/^Step /)).toBeNull();
    steps.forEach((sheet, index) => {
      expect(within(sheet).queryByRole("heading", { level: 2 })).toBeNull();
      expect(within(sheet).getByText(`Step ${PROCESS_PAGES[index + 1]!.step}`)).toBeInTheDocument();
    });
  });

  describe("the intro's index of the steps (design review, 2026-11-17)", () => {
    const index = () => within(sheets()[0]!).getByRole("list");

    it("lists the five steps the intro introduces, in order", async () => {
      await renderServer(<Process />);
      const steps = PROCESS_PAGES.slice(1);
      expect(steps).toHaveLength(5);
      const rows = within(index()).getAllByRole("listitem");
      expect(rows.map((row) => row.textContent)).toEqual(
        steps.map((step) => `${step.step}${step.title}${step.duration}`),
      );
    });

    it("is on the intro alone, and adds no heading to the outline", async () => {
      await renderServer(<Process />);
      sheets()
        .slice(1)
        .forEach((sheet) => expect(within(sheet).queryByRole("list")).toBeNull());
      expect(within(index()).queryAllByRole("heading")).toHaveLength(0);
    });

    const scss = readFileSync(join(dir, "Process.module.scss"), "utf8");

    it("is drawn from lg only, beside the copy, so a phone's sheet still fits one screen", () => {
      expect(scss).toMatch(
        /\.index \{\s*display: none;[\s\S]*?@include bp-lg \{\s*display: block;/,
      );
      expect(scss).toMatch(/\.intro \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    });
  });

  describe("the first sheet (Shivanshu, 2026-12-15)", () => {
    const scss = readFileSync(join(dir, "Process.module.scss"), "utf8");

    it("keeps the section's h2 for a screen reader only, so the steps' h3s sit under it", async () => {
      await renderServer(<Process />);
      const heading = screen.getByRole("heading", { level: 2, name: VISIT_PAGE.process.heading });
      expect(heading).toHaveClass("heading");
      expect(scss).toMatch(/\.heading \{\s*@include visually-hidden;/);
    });

    it("sets the index's names at 16px, half the 32px they reached", () => {
      expect(scss).toMatch(/\.indexTitle \{\s*font-size: var\(--font-size-base\);/);
    });

    it("pins the copy to the top start and the index to the bottom end, from lg", () => {
      expect(scss).toMatch(
        /\.intro \{[^}]*grid-template-rows: minmax\(0, 1fr\);[\s\S]*?\.content \{\s*align-self: start;\s*justify-content: flex-start;\s*\}\s*\.index \{\s*align-self: end;/,
      );
      expect(scss).not.toMatch(/\.intro \{[^}]*align-content: center/);
    });
  });

  describe("the hold", () => {
    const scss = readFileSync(join(dir, "Process.module.scss"), "utf8");
    const stack = scss.slice(scss.indexOf("@media (prefers-reduced-motion: no-preference)"));

    it("gives each sheet but the last half a screen of scroll before the next rises (Shivanshu, 2026-12-15)", () => {
      expect(scss).toMatch(/\$sheet-hold: 50svh;/);
      expect(stack).toMatch(/\.sheet:not\(:last-child\) \{\s*margin-block-end: \$sheet-hold;/);
    });

    it("grounds the holds in the sheets' own colour, and only in the stack", () => {
      expect(stack).toMatch(/\.sheets \{\s*background-color: var\(--process-sheet\);/);
      const plain = scss.slice(0, scss.indexOf("@media (prefers-reduced-motion: no-preference)"));
      expect(plain).not.toMatch(/margin-block-end: \$sheet-hold/);
    });
  });

  it("marks every sheet as a dark ground, for the light cursor dot", async () => {
    await renderServer(<Process />);
    sheets().forEach((sheet) => expect(sheet).toHaveAttribute("data-ground", "dark"));
  });

  it("renders every paragraph, duration and image of every page", async () => {
    await renderServer(<Process />);
    const items = sheets();
    PROCESS_PAGES.forEach((page, index) => {
      const sheet = within(items[index]!);
      page.body.forEach((paragraph) => expect(sheet.getByText(paragraph)).toBeInTheDocument());
      expect(sheet.getByText(page.duration)).toBeInTheDocument();
      expect(sheet.queryAllByRole("img").map((img) => img.getAttribute("alt"))).toEqual(
        page.images.map((image) => image.alt),
      );
    });
  });

  it("is the section alone: nothing wrapped round it, nothing held before it", async () => {
    // The hardware was held still under the first sheet from 2026-11-14 until
    // Shivanshu removed the hold (2026-12-12): it is the homepage's own
    // section again, and this one stands beside it.
    const { container } = await renderServer(<Process />);
    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild!.tagName).toBe("SECTION");
    expect(container.firstElementChild).toHaveAttribute("data-process", "");
    expect(container.querySelector("[data-process-stack], [data-process-held]")).toBeNull();
  });

  it("marks no sheet for a snap: the first rises whole, as the others do", async () => {
    await renderServer(<Process />);
    sheets().forEach((sheet) => {
      expect(sheet).not.toHaveAttribute("data-snap");
      expect(sheet).not.toHaveAttribute("style");
    });
  });

  it("no longer offers a scroll region: nothing scrolls sideways", async () => {
    const { container } = await renderServer(<Process />);
    expect(screen.queryByRole("group")).toBeNull();
    expect(container.querySelector("[tabindex]")).toBeNull();
  });
});

describe("the stack's mechanism", () => {
  // jsdom applies no CSS; e2e/process.spec.ts measures the stack in a browser.
  const scss = readFileSync(join(dir, "Process.module.scss"), "utf8");

  it("is a sticky sheet per page: the stack itself needs no timeline", async () => {
    expect(scss).toMatch(/position:\s*sticky/);
    expect(scss).not.toMatch(/view-timeline|timeline-scope/);
    // The one animation is the pictures' parallax.
    expect(scss.match(/animation-name:/g)).toHaveLength(1);
    expect(scss.match(/@keyframes/g)).toHaveLength(1);
  });

  describe("the pictures' parallax", () => {
    const stack = () => {
      const start = scss.indexOf("@media (prefers-reduced-motion: no-preference)");
      return scss.slice(start, scss.indexOf("// --- Sheet content"));
    };

    it("only in the stack, on a browser with scroll timelines", async () => {
      const block = stack();
      const at = block.indexOf("@supports (animation-timeline: view())");
      expect(at).toBeGreaterThan(-1);
      expect(block.slice(at)).toMatch(/animation-name:\s*process-parallax/);
    });

    it("runs on each frame's own way onto the screen", async () => {
      // On the screen's own edges, never the scroll padding (globals.scss).
      expect(stack()).toMatch(/animation-timeline:\s*view\(block 0px\);/);
      expect(stack()).toMatch(/animation-range:\s*entry 0% entry 100svh/);
      expect(stack()).toMatch(/animation-timing-function:\s*linear/);
    });

    it("has neither sheet nor frame be a scroll container, or view() would watch them", async () => {
      // overflow: hidden is a scroll container. Both clip, in the stack.
      const rules = stack().replace(/\/\/.*$/gm, "");
      expect(rules).not.toMatch(/overflow:\s*hidden/);
      expect(rules.match(/overflow:\s*clip/g)).toHaveLength(2);
    });

    it("keeps the sheets' shadows faint, and off the page either side of the stack", async () => {
      expect(scss).toMatch(/box-shadow:\s*0 \(-\$space-2\) \$space-8 rgba\(\$brown-950, 0\.2\)/);
      expect(scss.match(/\.sheets\s*\{[^}]*\}/)?.[0]).toMatch(/overflow:\s*clip/);
    });

    it("is a tenth shallower than the hero strip's", async () => {
      const hero = readFileSync(join(__dirname, "../../HomeHero/HomeHero.module.scss"), "utf8");
      const spare = (source: string, name: string) =>
        source.match(new RegExp(`\\$${name}:\\s*([\\d.]+)%`))?.[1];
      expect(spare(scss, "parallax-spare")).toBe("22.5");
      expect(Number(spare(scss, "parallax-spare"))).toBeCloseTo(
        Number(spare(hero, "hero-parallax-spare")) * 0.9,
      );
    });

    it("travels exactly the spare, so no frame ever shows past its picture", async () => {
      expect(stack()).toMatch(/block-size:\s*calc\(100% \+ #\{\$parallax-spare\}\)/);
      expect(scss).toMatch(
        /translate:\s*0 math\.div\(\$parallax-spare, 100% \+ \$parallax-spare\) \* -100%/,
      );
    });
  });

  it("pins only with motion allowed and a screen tall enough to hold a sheet", async () => {
    expect(scss).toMatch(
      /@media \(prefers-reduced-motion: no-preference\) and \(min-height: \$stack-min-block\)/,
    );
  });

  it("no longer reaches into the section before it", async () => {
    expect(scss).not.toMatch(/:has\(\+/);
    expect(scss).not.toMatch(/margin-block-start:\s*calc\(-1/);
  });

  // The hold and the snap were removed (Shivanshu, 2026-12-12). What made
  // them, and what made room for them, is gone; the stack is the sheets.
  describe("no hold and no snap", () => {
    const rules = scss.replace(/\/\/.*$/gm, "");

    it("holds nothing before the stack: no held box, its height or its foot", async () => {
      expect(rules).not.toMatch(/\.held\b|--held-block|--held-foot|\.stack\b/);
    });

    it("draws the first sheet at full size from the start, with nothing to grow", async () => {
      expect(rules).not.toMatch(/data-snap|\$snap-scale|\bscale:|transform-origin/);
      expect(rules).not.toMatch(/transition-property|transition-duration/);
    });

    // 96px below as well until 2026-12-20, when it moved from the homepage to
    // /visit, where the dark footer comes next.
    it("keeps 96px above the section, in the stack as out of it, and nothing below", async () => {
      expect(rules).toMatch(/\.process \{\s*padding-block-start: \$space-24;/);
      expect(rules).not.toMatch(/\.process \{[^}]*padding-block(-end)?:/);
    });

    it("still pins every sheet, the first included, at the top of the screen", async () => {
      const stack = rules.slice(rules.indexOf("@media (prefers-reduced-motion: no-preference)"));
      expect(stack).toMatch(/\.sheet \{\s*position: sticky;\s*inset-block-start: 0;/);
      expect(stack).toMatch(/block-size: 100svh/);
    });
  });

  it("ships no client code", async () => {
    // SheetSnap was its one island from 2026-11-14 until the snap went
    // (2026-12-12). The stack is the browser's own scrolling again.
    const client = readdirSync(dir)
      .filter((name) => /\.tsx?$/.test(name) && !/ \d+\./.test(name))
      .filter((file) => /["']use client["']/.test(readFileSync(join(dir, file), "utf8")));
    expect(client).toEqual([]);
    expect(readdirSync(dir)).not.toContain("SheetSnap.tsx");
  });
});
