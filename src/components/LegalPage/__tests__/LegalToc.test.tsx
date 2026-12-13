import { act, render, screen } from "@testing-library/react";
import { stubBrowser, type FakeBrowser } from "../../../__tests__/helpers/browser";
import { LegalToc } from "../LegalToc";

/**
 * The rail's own scroll: when the list is taller than the rail, the marked
 * section is brought into it. jsdom lays nothing out, so the list's heights
 * are given, and scrollIntoView is a spy.
 */

const SECTIONS = [
  { id: "one", title: "One" },
  { id: "two", title: "Two" },
];

let browser: FakeBrowser;
let overflows = true;
const scrollIntoView = jest.fn();

beforeAll(() => {
  Object.defineProperty(HTMLOListElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => (overflows ? 800 : 400),
  });
  Object.defineProperty(HTMLOListElement.prototype, "clientHeight", {
    configurable: true,
    get: () => 400,
  });
  Element.prototype.scrollIntoView = scrollIntoView;
});

beforeEach(() => {
  browser = stubBrowser();
  overflows = true;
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
  it("glides the marked section into a rail that scrolls", () => {
    draw();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "smooth" });
    // The one marked: jsdom has no scroll room, so the last section is.
    const marked = screen.getAllByRole("link").find((link) => link.dataset.active === "true");
    expect(marked).toBeDefined();
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(marked);
  });

  it("jumps instead under reduced motion, which an explicit smooth would override", () => {
    browser.reduced = true;
    draw();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "auto" });
    expect(scrollIntoView).not.toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "smooth" }),
    );
  });

  it("leaves a rail that fits alone, so it cannot nudge the page", () => {
    overflows = false;
    draw();
    expect(scrollIntoView).not.toHaveBeenCalled();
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
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
