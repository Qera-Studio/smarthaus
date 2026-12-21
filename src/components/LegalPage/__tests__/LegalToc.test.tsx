import { act, render, screen } from "@testing-library/react";
import { stubBrowser, type FakeBrowser } from "../../../__tests__/helpers/browser";
import { LegalToc } from "../LegalToc";

/**
 * The rail's own scroll: when the list is taller than the rail, the marked
 * section is brought into it, and the page is left where it is. jsdom lays
 * nothing out, so the list and the marked entry are given their places, and
 * scrollBy is a spy. e2e/legal.spec.ts has the page itself.
 */

const SECTIONS = [
  { id: "one", title: "One" },
  { id: "two", title: "Two" },
];

/** The list's box on the screen, and the marked entry's. */
const RAIL = { top: 100, bottom: 500 };
let entry = { top: 0, bottom: 0 };

let browser: FakeBrowser;
const scrollBy = jest.fn();
const scrollIntoView = jest.fn();
const measure = Element.prototype.getBoundingClientRect;

beforeAll(() => {
  Element.prototype.scrollBy = scrollBy;
  Element.prototype.scrollIntoView = scrollIntoView;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this instanceof HTMLOListElement) return RAIL as DOMRect;
    if (this instanceof HTMLAnchorElement) return entry as DOMRect;
    return measure.call(this);
  };
});

afterAll(() => {
  Element.prototype.getBoundingClientRect = measure;
});

beforeEach(() => {
  browser = stubBrowser();
  entry = { top: 540, bottom: 580 };
  scrollBy.mockClear();
  scrollIntoView.mockClear();
  for (const { id, title } of SECTIONS) {
    const heading = document.createElement("h2");
    heading.id = id;
    heading.textContent = title;
    document.body.append(heading);
  }
});

afterEach(() => {
  for (const { id } of SECTIONS) document.getElementById(id)?.remove();
});

const draw = () => render(<LegalToc sections={SECTIONS} label="Policy sections" />);

describe("LegalToc's rail", () => {
  it.each([
    ["below the rail, up to its foot", { top: 540, bottom: 580 }, 80],
    ["cut off at the foot, the rest of the way", { top: 480, bottom: 520 }, 20],
    ["above the rail, down to its head", { top: 30, bottom: 70 }, -70],
    ["cut off at the head, the rest of the way", { top: 90, bottom: 130 }, -10],
  ])("brings a marked section %s", (_, place, top) => {
    entry = place;
    draw();
    expect(scrollBy).toHaveBeenLastCalledWith({ top, behavior: "smooth" });
    expect(scrollBy.mock.contexts.at(-1)).toBe(screen.getByRole("list"));
  });

  // scrollIntoView scrolls every box it is in, and the page is one of them: at
  // the foot of a policy it pulled the page 529px back up.
  it("scrolls the list alone, never the page with it", () => {
    draw();
    expect(scrollBy).toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("jumps instead under reduced motion, which an explicit smooth would override", () => {
    browser.reduced = true;
    draw();
    expect(scrollBy).toHaveBeenCalledWith({ top: 80, behavior: "auto" });
    expect(scrollBy).not.toHaveBeenCalledWith(expect.objectContaining({ behavior: "smooth" }));
  });

  it.each([
    ["in the middle", { top: 280, bottom: 320 }],
    ["right at the head", { top: 100, bottom: 140 }],
    ["right at the foot", { top: 460, bottom: 500 }],
  ])("leaves the list alone with the marked section %s", (_, place) => {
    entry = place;
    draw();
    expect(scrollBy).not.toHaveBeenCalled();
  });
});

/**
 * Which section the rail marks. The page is given room to scroll, so the
 * reading line decides rather than the bottom-of-page rule; each heading's
 * position is given, as jsdom lays nothing out.
 */
describe("LegalToc's marked section", () => {
  const SCREEN = window.innerHeight;
  const place = (tops: Record<string, number>) => {
    for (const [id, top] of Object.entries(tops)) {
      document.getElementById(id)!.getBoundingClientRect = () => ({ top }) as DOMRect;
    }
  };
  const marked = () =>
    screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "true")
      .map((link) => link.textContent);
  const lineObserver = () => browser.observers.at(-1)!;

  beforeEach(() => {
    Object.defineProperty(document.documentElement, "scrollHeight", {
      configurable: true,
      value: 5000,
    });
  });

  afterEach(() => {
    delete (document.documentElement as { scrollHeight?: number }).scrollHeight;
    Object.defineProperty(window, "innerHeight", { configurable: true, value: SCREEN });
  });

  it("marks the last heading to have crossed the reading line, 256px down", () => {
    place({ one: 300, two: 1200 });
    draw();
    // Nothing has crossed yet: the reader is above the first heading.
    expect(marked()).toEqual(["One"]);

    place({ one: -600, two: 250 });
    act(() => browser.intersect({ isIntersecting: true }));
    expect(marked()).toEqual(["Two"]);

    place({ one: -300, two: 260 });
    act(() => {
      window.dispatchEvent(new Event("scrollend"));
    });
    expect(marked()).toEqual(["One"]);
  });

  it("draws the reading line 160px below the page's --legal-anchor-offset", () => {
    document.getElementById("one")!.style.setProperty("--legal-anchor-offset", "40px");
    // Past the default line of 256px, but not past 40 + 160.
    place({ one: -600, two: 230 });
    draw();
    expect(marked()).toEqual(["One"]);
    expect(lineObserver().options?.rootMargin).toBe(`-200px 0px -${SCREEN - 202}px 0px`);
  });

  it("rebuilds its observers against the new viewport on a resize", () => {
    place({ one: 0, two: 900 });
    draw();
    const before = [...browser.observers];
    expect(lineObserver().options?.rootMargin).toBe(`-256px 0px -${SCREEN - 258}px 0px`);

    Object.defineProperty(window, "innerHeight", { configurable: true, value: 500 });
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(before.every((observer) => observer.disconnected)).toBe(true);
    expect(lineObserver().options?.rootMargin).toBe("-256px 0px -242px 0px");
    expect(lineObserver().observed.map((heading) => heading.id)).toEqual(["one", "two"]);
  });

  it("keeps the first section marked, and watches nothing, while no heading is on the page", () => {
    for (const { id } of SECTIONS) document.getElementById(id)!.remove();
    draw();
    expect(marked()).toEqual(["One"]);
    expect(browser.observers).toHaveLength(0);
  });

  it("marks and scrolls nothing for a document with no sections", () => {
    render(<LegalToc sections={[]} label="Policy sections" />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(browser.observers).toHaveLength(0);
    expect(scrollBy).not.toHaveBeenCalled();
  });
});
