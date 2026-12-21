import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { compile } from "sass";

import { NavShell, SHEET_CLOSE_MS } from "../NavShell";
import { trackGround, watchGround } from "../ground";

/**
 * When the bar is in two colours and when in one (checklist 71). By itself it
 * turns along a dark section's own edge, which is the stylesheet's and
 * ground.ts's; with a menu open, or under the keyboard, the real bar turns
 * whole. ground.test.ts holds what ground.ts reads; this holds when NavShell
 * asks it, and what it does with the answer.
 */

let mockPathname = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));
jest.mock("../ground", () => ({ trackGround: jest.fn(), watchGround: jest.fn() }));

const stopTracking = jest.fn();
const stopWatching = jest.fn();
/** Tells NavShell what is under the sheet, as the last watch would. */
const say = (ground: "dark" | "light") =>
  act(() => jest.mocked(watchGround).mock.lastCall![1](ground));

/** Watches started and not stopped. */
const watching = () => jest.mocked(watchGround).mock.calls.length - stopWatching.mock.calls.length;

const originals = {
  io: window.IntersectionObserver,
  ro: window.ResizeObserver,
  mm: window.matchMedia,
  supports: CSS.supports,
};
let observers: { callback: IntersectionObserverCallback; targets: Element[] }[] = [];

beforeEach(() => {
  jest.useFakeTimers();
  mockPathname = "/";
  jest.mocked(trackGround).mockReset().mockReturnValue(stopTracking);
  jest.mocked(watchGround).mockReset().mockReturnValue(stopWatching);
  stopTracking.mockReset();
  stopWatching.mockReset();
  observers = [];
  window.IntersectionObserver = class {
    targets: Element[] = [];
    constructor(public callback: IntersectionObserverCallback) {
      observers.push(this);
    }
    observe(target: Element) {
      this.targets.push(target);
    }
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  jest.useRealTimers();
  window.IntersectionObserver = originals.io;
  window.ResizeObserver = originals.ro;
  window.matchMedia = originals.mm;
  CSS.supports = originals.supports;
  document.body.replaceChildren();
});

const shell = () => (
  <NavShell
    brandMark={<a href="/">mark</a>}
    brandFull={<span>full</span>}
    links={
      <ul>
        <li data-menu-zone>
          <button type="button">Solutions</button>
        </li>
      </ul>
    }
    solutions={<a href="#solutions">Garage</a>}
    cta={<a href="/contact">Book</a>}
    footer={<span>foot</span>}
    inverse={<span>the light row</span>}
  />
);

function renderNav() {
  const utils = render(shell());
  const header = document.querySelector("header")!;
  const settle = (ms = 0) => act(() => jest.advanceTimersByTime(ms));
  settle();
  return { ...utils, header, settle, plane: header.querySelector("[data-nav-inverse]")! };
}

/** Focus as a key gives it: jsdom never matches :focus-visible itself. */
function tabTo(el: HTMLElement, visible = true) {
  const matches = el.matches.bind(el);
  jest
    .spyOn(el, "matches")
    .mockImplementation((selector) =>
      selector === ":focus-visible" ? visible : matches(selector),
    );
  act(() => el.focus());
}

describe("the bar's light copy", () => {
  it("is drawing only: out of reach of a key, a press and a screen reader", () => {
    const { plane } = renderNav();
    expect(plane).toHaveAttribute("aria-hidden", "true");
    expect(plane).toHaveAttribute("inert");
    expect(plane).toHaveTextContent("the light row");
    expect(plane.querySelector("a, button, [tabindex]")).toBeNull();
  });

  it("is cut to the page's dark boxes, and to the next page's on the next page", () => {
    const { header, plane, rerender, unmount } = renderNav();
    expect(trackGround).toHaveBeenCalledTimes(1);
    expect(trackGround).toHaveBeenCalledWith(header, plane);
    mockPathname = "/about";
    rerender(shell());
    expect(stopTracking).toHaveBeenCalledTimes(1);
    expect(trackGround).toHaveBeenCalledTimes(2);
    unmount();
    expect(stopTracking).toHaveBeenCalledTimes(2);
  });
});

describe("one colour for the whole bar", () => {
  it("is not asked for by a bar at work on its own: CSS follows the scroll", () => {
    const { header } = renderNav();
    expect(watchGround).not.toHaveBeenCalled();
    expect(header).not.toHaveAttribute("data-ground");
  });

  it("is taken while the menu is open, as what is under the two of them", () => {
    const { header, settle } = renderNav();
    fireEvent.click(screen.getByRole("button", { name: "Solutions" }));
    settle();
    expect(watching()).toBe(1);
    expect(jest.mocked(watchGround).mock.lastCall![0]).toBe(header);
    say("dark");
    expect(header).toHaveAttribute("data-ground", "dark");
    say("light");
    expect(header).toHaveAttribute("data-ground", "light");
  });

  it("is held until the menu has folded, then given back", () => {
    const { header, settle } = renderNav();
    fireEvent.click(screen.getByRole("button", { name: "Solutions" }));
    settle();
    say("dark");
    fireEvent.pointerDown(document.body);
    expect(header).not.toHaveAttribute("data-menu");
    settle(SHEET_CLOSE_MS - 1);
    expect(watching()).toBe(1);
    settle(1);
    expect(watching()).toBe(0);
    expect(header).not.toHaveAttribute("data-ground");
  });

  it("is not given back at all if the menu opens again while it folds", () => {
    const { settle } = renderNav();
    const trigger = screen.getByRole("button", { name: "Solutions" });
    fireEvent.click(trigger);
    settle();
    fireEvent.pointerDown(document.body);
    settle(SHEET_CLOSE_MS / 2);
    fireEvent.click(trigger);
    settle(SHEET_CLOSE_MS * 2);
    expect(watching()).toBe(1);
  });

  it("is taken by the phone's menu too", () => {
    const { settle } = renderNav();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    settle();
    expect(watching()).toBe(1);
  });

  it("reads again when the bar shrinks under an open menu, and on the next page", () => {
    const { header, settle, rerender } = renderNav();
    fireEvent.click(screen.getByRole("button", { name: "Solutions" }));
    settle();
    const started = jest.mocked(watchGround).mock.calls.length;
    const sentinel = header.previousElementSibling!;
    const stuck = observers.find((o) => o.targets.includes(sentinel))!;
    act(() =>
      stuck.callback(
        [{ target: sentinel, isIntersecting: false } as unknown as IntersectionObserverEntry],
        stuck as unknown as IntersectionObserver,
      ),
    );
    expect(header).toHaveAttribute("data-stuck");
    expect(jest.mocked(watchGround).mock.calls.length).toBe(started + 1);
    expect(watching()).toBe(1);
    mockPathname = "/about";
    rerender(shell());
    expect(jest.mocked(watchGround).mock.calls.length).toBeGreaterThan(started + 1);
    expect(watching()).toBe(1);
  });

  describe("under the keyboard", () => {
    // The focus ring is the real control's, and the light copy lay over it.
    it("is taken while a ring shows in the bar, and given back once focus leaves", () => {
      const { header, settle } = renderNav();
      const book = screen.getByRole("link", { name: "Book" });
      tabTo(book);
      settle();
      expect(watching()).toBe(1);
      say("dark");
      expect(header).toHaveAttribute("data-ground", "dark");
      act(() => book.blur());
      settle(SHEET_CLOSE_MS);
      expect(watching()).toBe(0);
      expect(header).not.toHaveAttribute("data-ground");
    });

    it("is not taken by a press, which shows no ring", () => {
      const { settle } = renderNav();
      tabTo(screen.getByRole("link", { name: "Book" }), false);
      settle(SHEET_CLOSE_MS);
      expect(watchGround).not.toHaveBeenCalled();
    });

    it("stays while focus moves along the bar", () => {
      const { settle } = renderNav();
      tabTo(screen.getByRole("link", { name: "mark" }));
      settle();
      tabTo(screen.getByRole("link", { name: "Book" }));
      settle(SHEET_CLOSE_MS * 2);
      expect(watching()).toBe(1);
    });
  });

  // On an iPhone the two layers of the light copy came apart in a fast scroll
  // and both bars showed at once (Shivanshu, 2026-12-21). One layer cannot.
  describe("on a phone or a touch screen", () => {
    /** The queries that hold; every other fails. */
    const screenIs = (...held: string[]) => {
      window.matchMedia = ((query: string) => ({
        matches: held.includes(query),
        media: query,
        addEventListener() {},
        removeEventListener() {},
      })) as unknown as typeof window.matchMedia;
    };
    const WIDE = "(min-width: 1024px)";
    const MOUSE = "(pointer: fine)";

    it.each([
      ["a phone", []],
      ["a tablet on its side", [WIDE]],
      ["a narrow window with a mouse", [MOUSE]],
    ])("is how the bar always is on %s", (_what, held) => {
      screenIs(...held);
      const { header, unmount } = renderNav();
      expect(watching()).toBe(1);
      say("dark");
      expect(header).toHaveAttribute("data-ground", "dark");
      say("light");
      expect(header).toHaveAttribute("data-ground", "light");
      unmount();
      expect(watching()).toBe(0);
    });

    it("keeps its colour as the phone's menu opens and folds", () => {
      screenIs();
      const { header, settle } = renderNav();
      say("dark");
      fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
      settle();
      expect(watching()).toBe(1);
      say("dark");
      fireEvent.click(screen.getByRole("button", { name: "Close menu" }));
      settle(SHEET_CLOSE_MS);
      expect(watching()).toBe(1);
      expect(header).not.toHaveAttribute("data-open");
    });

    it("keeps its colour while it looks again, as the page leaves its top or changes", () => {
      screenIs();
      const { header, rerender } = renderNav();
      say("dark");
      const lost = jest.fn();
      const watcher = new MutationObserver(lost);
      watcher.observe(header, { attributes: true, attributeFilter: ["data-ground"] });
      const sentinel = header.previousElementSibling!;
      const top = observers.find((o) => o.targets.includes(sentinel))!;
      act(() =>
        top.callback(
          [{ target: sentinel, isIntersecting: false } as unknown as IntersectionObserverEntry],
          top as unknown as IntersectionObserver,
        ),
      );
      mockPathname = "/about";
      rerender(shell());
      expect(jest.mocked(watchGround).mock.calls.length).toBeGreaterThan(2);
      expect(watching()).toBe(1);
      expect(header).toHaveAttribute("data-ground", "dark");
      expect(watcher.takeRecords()).toEqual([]);
    });

    it("leaves a wide screen with a mouse to the section's own edge", () => {
      screenIs(WIDE, MOUSE);
      renderNav();
      expect(watchGround).not.toHaveBeenCalled();
    });
  });

  it("is how the bar always is where CSS cannot follow the scroll", () => {
    CSS.supports = jest.fn(() => false);
    const { header, unmount } = renderNav();
    expect(CSS.supports).toHaveBeenCalledWith("animation-timeline: scroll()");
    expect(watching()).toBe(1);
    say("dark");
    expect(header).toHaveAttribute("data-ground", "dark");
    unmount();
    expect(watching()).toBe(0);
  });
});

describe("the fold it waits for", () => {
  // The stylesheet's own two times, the items leaving and then the panel
  // folding, with no more than a tenth of a second to spare.
  it("is as long as the stylesheet's", () => {
    const css = compile(join(__dirname, "../Nav.module.scss")).css.replace(/\s+/g, " ");
    const ms = (name: string) => Number(css.match(new RegExp(`${name}: (\\d+)ms;`))![1]);
    expect(css).toContain(
      "--nav-collapse-hold: calc( (4 * var(--nav-stagger-step-out) + var(--nav-item-duration-out)) * 0.9 );",
    );
    const hold = (4 * ms("--nav-stagger-step-out") + ms("--nav-item-duration-out")) * 0.9;
    const fold = hold + ms("--nav-collapse-duration");
    expect(SHEET_CLOSE_MS).toBeGreaterThanOrEqual(fold);
    expect(SHEET_CLOSE_MS).toBeLessThan(fold + 100);
  });
});
