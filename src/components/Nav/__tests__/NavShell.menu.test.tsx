import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

import { MENU_CLOSE_DELAY_MS, NavShell } from "../NavShell";

/**
 * The Solutions menu's state, which NavShell holds: from lg the panel under
 * the bar (data-menu), and below lg the solutions shown in place of the
 * links (data-sub). The stylesheet does the moving; what is asserted here is
 * when each state is set, where focus goes, and what is inert.
 */

let mockPathname = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

// jsdom has no PointerEvent; without one fireEvent drops pointerType.
class FakePointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "";
  }
}

class FakeIO {
  static all: FakeIO[] = [];
  targets: Element[] = [];
  constructor(public callback: IntersectionObserverCallback) {
    FakeIO.all.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {}
  deliver(target: Element, isIntersecting: boolean) {
    this.callback(
      [{ target, isIntersecting } as unknown as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

class FakeRO {
  static all: FakeRO[] = [];
  targets: Element[] = [];
  disconnected = false;
  constructor(public callback: ResizeObserverCallback) {
    FakeRO.all.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  deliver(target: Element, blockSize: number) {
    this.callback(
      [
        {
          target,
          borderBoxSize: [{ blockSize, inlineSize: 500 }],
        } as unknown as ResizeObserverEntry,
      ],
      this as unknown as ResizeObserver,
    );
  }
}

let wide = true;
const breakpointListeners: Array<() => void> = [];

const originals = {
  io: window.IntersectionObserver,
  ro: window.ResizeObserver,
  mm: window.matchMedia,
};

beforeAll(() => {
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: FakePointerEvent });
});

beforeEach(() => {
  jest.useFakeTimers();
  mockPathname = "/";
  wide = true;
  breakpointListeners.length = 0;
  FakeIO.all = [];
  window.IntersectionObserver = FakeIO as unknown as typeof IntersectionObserver;
  FakeRO.all = [];
  window.ResizeObserver = FakeRO as unknown as typeof ResizeObserver;
  window.matchMedia = ((query: string) => ({
    get matches() {
      return wide;
    },
    media: query,
    addEventListener: (_: string, listener: () => void) => breakpointListeners.push(listener),
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  jest.useRealTimers();
  window.IntersectionObserver = originals.io;
  window.ResizeObserver = originals.ro;
  window.matchMedia = originals.mm;
  document.body.replaceChildren();
});

function renderNav() {
  const footer = document.createElement("footer");
  document.body.append(footer);
  const utils = render(
    <>
      <NavShell
        brandMark={<span>mark</span>}
        brandFull={<span>full</span>}
        links={
          <ul>
            <li data-menu-zone>
              <button type="button">Solutions</button>
              <div data-menu-panel>
                <div>
                  <div data-testid="menu-body">
                    <a href="#solutions">Cameras</a>
                    <a href="#solutions">Lighting</a>
                  </div>
                </div>
              </div>
            </li>
            <li>
              <a href="/pricing">Pricing</a>
            </li>
          </ul>
        }
        solutions={<a href="#solutions">Garage</a>}
        cta={<a href="/contact">Book</a>}
        footer={<span>foot</span>}
        inverse={<span>light copy</span>}
      />
      <button type="button">elsewhere on the page</button>
    </>,
  );
  const header = document.querySelector("header")!;
  const zone = header.querySelector<HTMLElement>("[data-menu-zone]")!;
  const trigger = zone.querySelector<HTMLButtonElement>(":scope > button")!;
  const panel = zone.querySelector<HTMLElement>("[data-menu-panel]")!;
  return { ...utils, header, zone, trigger, panel, footer };
}

const isOpen = (header: HTMLElement) => header.hasAttribute("data-menu");
const onSub = (header: HTMLElement) => header.hasAttribute("data-sub");

/**
 * A click that a handler may cancel, and whether one did. `detail` counts the
 * presses of a pointer: 0 is a click with none, Enter or Space on a button.
 */
function click(target: Element, detail = 1) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, detail });
  act(() => {
    target.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

describe("NavShell: the server's HTML", () => {
  // It cannot know the width. Rendered inert, the panel took the desktop's
  // links with it, unreachable without JavaScript (found 2026-12-04); below
  // lg the stylesheet hides it instead, under (scripting: none).
  it("never renders the panel inert", () => {
    const html = renderToStaticMarkup(
      <NavShell
        brandMark={<span>mark</span>}
        brandFull={<span>full</span>}
        links={<a href="/pricing">Pricing</a>}
        solutions={<a href="#solutions">Garage</a>}
        cta={<a href="/contact">Book</a>}
        footer={<span>foot</span>}
        inverse={<span>light copy</span>}
      />,
    );
    const page = document.createElement("div");
    page.innerHTML = html;
    const links = page.querySelector("nav")!;
    expect(links).toHaveTextContent("Pricing");
    expect(links.closest("[inert]")).toBeNull();
  });

  it("makes it inert below lg once it has measured", () => {
    wide = false;
    const { header } = renderNav();
    expect(header.querySelector("nav")!.closest("[id]")).toHaveAttribute("inert");
  });

  it("and never from lg, where it holds the links", () => {
    const { header } = renderNav();
    expect(header.querySelector("nav")!.closest("[id]")).not.toHaveAttribute("inert");
  });
});

describe("NavShell: the solution opening's hook", () => {
  // globals.scss names the bar through it: a module's name would be renamed.
  it("marks the header with an attribute no module renames", () => {
    const { header } = renderNav();
    expect(header).toHaveAttribute("data-site-nav");
    expect(document.querySelectorAll("[data-site-nav]")).toHaveLength(1);
  });
});

describe("NavShell: the Solutions menu, from lg", () => {
  describe("by mouse", () => {
    it("is shut to begin with", () => {
      const { header } = renderNav();
      expect(isOpen(header)).toBe(false);
    });

    it("opens when the pointer enters the Solutions item", () => {
      const { header, zone } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      expect(isOpen(header)).toBe(true);
    });

    it("says it was the hover, which the stylesheet animates", () => {
      const { header, zone } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      expect(header).toHaveAttribute("data-menu", "hover");
    });

    it("waits MENU_CLOSE_DELAY_MS after the pointer leaves, then closes", () => {
      const { header, zone } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      fireEvent.pointerLeave(zone, { pointerType: "mouse" });
      act(() => jest.advanceTimersByTime(MENU_CLOSE_DELAY_MS - 1));
      expect(isOpen(header)).toBe(true);
      act(() => jest.advanceTimersByTime(1));
      expect(isOpen(header)).toBe(false);
    });

    it("stays open when the pointer comes back within the delay", () => {
      const { header, zone } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      fireEvent.pointerLeave(zone, { pointerType: "mouse" });
      act(() => jest.advanceTimersByTime(MENU_CLOSE_DELAY_MS / 2));
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      act(() => jest.advanceTimersByTime(MENU_CLOSE_DELAY_MS * 2));
      expect(isOpen(header)).toBe(true);
    });

    it("leaves a finger to the tap, not the hover", () => {
      const { header, zone } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "touch" });
      expect(isOpen(header)).toBe(false);
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      fireEvent.pointerLeave(zone, { pointerType: "touch" });
      act(() => jest.advanceTimersByTime(MENU_CLOSE_DELAY_MS));
      expect(isOpen(header)).toBe(true);
    });

    it("a click on Solutions under the hover leaves it open, and goes nowhere", () => {
      const { header, zone, trigger } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      click(trigger);
      expect(header).toHaveAttribute("data-menu", "hover");
      click(trigger);
      expect(isOpen(header)).toBe(true);
    });

    it("a click on Solutions while it is shut opens it", () => {
      const { header, trigger } = renderNav();
      click(trigger);
      expect(header).toHaveAttribute("data-menu", "hover");
    });

    it("closes when one of its solutions is chosen", () => {
      const { header, zone, panel } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      expect(click(panel.querySelector("a")!)).toBe(false);
      expect(isOpen(header)).toBe(false);
    });

    it("is untouched by a click on another link", () => {
      const { header, zone } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      expect(click(screen.getByRole("link", { name: "Pricing" }))).toBe(false);
      expect(isOpen(header)).toBe(true);
    });

    it("closes on a press outside it", () => {
      const { header, zone } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      fireEvent.pointerDown(screen.getByRole("button", { name: "elsewhere on the page" }));
      expect(isOpen(header)).toBe(false);
    });

    it("stays open on a press inside it", () => {
      const { header, zone, panel } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      fireEvent.pointerDown(panel);
      expect(isOpen(header)).toBe(true);
    });
  });

  describe("by keyboard", () => {
    it("opens when focus reaches the Solutions button", () => {
      const { header, trigger } = renderNav();
      act(() => trigger.focus());
      expect(isOpen(header)).toBe(true);
    });

    it("says it was the keyboard, which the stylesheet shows at once", () => {
      const { header, trigger } = renderNav();
      act(() => trigger.focus());
      expect(header).toHaveAttribute("data-menu", "focus");
    });

    it("a hover never slows down a menu the keyboard has open", () => {
      const { header, zone, trigger } = renderNav();
      act(() => trigger.focus());
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      expect(header).toHaveAttribute("data-menu", "focus");
    });

    it("focus arriving on a hovered menu shows it at once", () => {
      const { header, zone, trigger } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      act(() => trigger.focus());
      expect(header).toHaveAttribute("data-menu", "focus");
    });

    it("stays open while focus moves through its solutions", () => {
      const { header, trigger, panel } = renderNav();
      act(() => trigger.focus());
      act(() => panel.querySelector("a")!.focus());
      expect(isOpen(header)).toBe(true);
    });

    it("closes at once when focus leaves it, with no delay", () => {
      const { header, trigger } = renderNav();
      act(() => trigger.focus());
      act(() => screen.getByRole("link", { name: "Pricing" }).focus());
      expect(isOpen(header)).toBe(false);
    });

    it("cancels a pending close when focus arrives", () => {
      const { header, zone, trigger } = renderNav();
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      fireEvent.pointerLeave(zone, { pointerType: "mouse" });
      act(() => trigger.focus());
      act(() => jest.advanceTimersByTime(MENU_CLOSE_DELAY_MS * 2));
      expect(isOpen(header)).toBe(true);
    });

    it("Escape closes it and puts focus back on the Solutions button", () => {
      const { header, trigger, panel } = renderNav();
      act(() => trigger.focus());
      act(() => panel.querySelector("a")!.focus());
      fireEvent.keyDown(document, { key: "Escape" });
      expect(isOpen(header)).toBe(false);
      expect(trigger).toHaveFocus();
    });

    it("Escape on the Solutions button itself keeps it shut, not reopened by the focus", () => {
      const { header, trigger } = renderNav();
      act(() => trigger.focus());
      fireEvent.keyDown(document, { key: "Escape" });
      expect(isOpen(header)).toBe(false);
      expect(trigger).toHaveFocus();
    });

    it("opens again when focus next arrives", () => {
      const { header, trigger, panel } = renderNav();
      act(() => trigger.focus());
      fireEvent.keyDown(document, { key: "Escape" });
      act(() => panel.querySelector("a")!.focus());
      expect(isOpen(header)).toBe(true);
    });

    it("Enter or Space on Solutions after Escape opens it again, at once", () => {
      const { header, trigger } = renderNav();
      act(() => trigger.focus());
      fireEvent.keyDown(document, { key: "Escape" });
      expect(isOpen(header)).toBe(false);
      click(trigger, 0);
      expect(header).toHaveAttribute("data-menu", "focus");
    });

    it("ignores other keys", () => {
      const { header, trigger } = renderNav();
      act(() => trigger.focus());
      fireEvent.keyDown(document, { key: "Enter" });
      expect(isOpen(header)).toBe(true);
    });

    it("stops listening for Escape once closed", () => {
      const { header, trigger } = renderNav();
      const pricing = screen.getByRole("link", { name: "Pricing" });
      act(() => trigger.focus());
      act(() => pricing.focus());
      fireEvent.keyDown(document, { key: "Escape" });
      expect(isOpen(header)).toBe(false);
      expect(pricing).toHaveFocus();
    });
  });

  describe("by a tap, on a screen with no hover to open it", () => {
    it("the first tap on Solutions opens the menu", () => {
      const { header, trigger } = renderNav();
      click(trigger);
      expect(isOpen(header)).toBe(true);
      expect(header).toHaveAttribute("data-menu", "hover");
    });

    it("the second leaves it open", () => {
      const { header, trigger } = renderNav();
      click(trigger);
      click(trigger);
      expect(isOpen(header)).toBe(true);
    });
  });

  describe("what it tells the page", () => {
    it("is inert while shut and reachable while open", () => {
      const { zone, panel } = renderNav();
      expect(panel).toHaveAttribute("inert");
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      expect(panel).not.toHaveAttribute("inert");
    });

    it("the Solutions button says whether it is open", () => {
      const { zone, trigger } = renderNav();
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      fireEvent.pointerEnter(zone, { pointerType: "mouse" });
      expect(trigger).toHaveAttribute("aria-expanded", "true");
    });
  });

  describe("the panel's open height, for the capsule's glass", () => {
    const watching = (body: Element) => FakeRO.all.find((ro) => ro.targets.includes(body));

    it("watches the panel's content, which keeps its height while the panel opens", () => {
      renderNav();
      expect(watching(screen.getByTestId("menu-body"))).toBeDefined();
    });

    it("writes it on the header for the stylesheet", () => {
      const { header } = renderNav();
      const body = screen.getByTestId("menu-body");
      act(() => watching(body)!.deliver(body, 360));
      expect(header.style.getPropertyValue("--nav-menu-block")).toBe("360px");
    });

    it("keeps it current when the content changes height", () => {
      const { header } = renderNav();
      const body = screen.getByTestId("menu-body");
      act(() => watching(body)!.deliver(body, 360));
      act(() => watching(body)!.deliver(body, 412.5));
      expect(header.style.getPropertyValue("--nav-menu-block")).toBe("412.5px");
    });

    it("stops watching when it unmounts", () => {
      const { unmount } = renderNav();
      const observer = watching(screen.getByTestId("menu-body"))!;
      unmount();
      expect(observer.disconnected).toBe(true);
    });
  });

  it("closes when the footer takes the screen", () => {
    const { header, zone, footer } = renderNav();
    fireEvent.pointerEnter(zone, { pointerType: "mouse" });
    const observer = FakeIO.all.find((io) => io.targets.includes(footer))!;
    act(() => observer.deliver(footer, true));
    expect(isOpen(header)).toBe(false);
  });

  it("closes when the window narrows below lg", () => {
    const { header, zone } = renderNav();
    fireEvent.pointerEnter(zone, { pointerType: "mouse" });
    wide = false;
    act(() => breakpointListeners.forEach((listener) => listener()));
    expect(isOpen(header)).toBe(false);
  });

  it("drops a pending close when it unmounts", () => {
    const { zone, unmount } = renderNav();
    fireEvent.pointerEnter(zone, { pointerType: "mouse" });
    fireEvent.pointerLeave(zone, { pointerType: "mouse" });
    unmount();
    expect(() => act(() => jest.advanceTimersByTime(MENU_CLOSE_DELAY_MS))).not.toThrow();
  });
});

describe("NavShell: the solutions in the phone menu", () => {
  beforeEach(() => {
    wide = false;
  });

  function openMenu() {
    const nav = renderNav();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    return nav;
  }

  const back = () => screen.getByRole("button", { name: "Back", hidden: true });
  // Back's wrapper is the 0fr child; its parent is the side that goes inert.
  const sub = () => back().parentElement!.parentElement!;
  const linksNav = (header: HTMLElement) => header.querySelector("nav")!;
  const panelOf = (header: HTMLElement) => linksNav(header).closest<HTMLElement>("[id]")!;

  it("mounts no copy of the solutions until they are first asked for", () => {
    openMenu();
    expect(screen.queryByRole("link", { name: "Garage", hidden: true })).toBeNull();
  });

  it("keeps the copy once it has been shown, so Back has something to slide away", () => {
    const { trigger } = openMenu();
    click(trigger);
    fireEvent.click(back());
    expect(screen.getByRole("link", { name: "Garage", hidden: true })).toBeInTheDocument();
  });

  it("shows the links to begin with, the solutions inert", () => {
    const { header } = openMenu();
    expect(onSub(header)).toBe(false);
    expect(sub()).toHaveAttribute("inert");
    expect(linksNav(header)).not.toHaveAttribute("inert");
  });

  it("a tap on Solutions shows the solutions in place of the links", () => {
    const { header, trigger } = openMenu();
    click(trigger);
    expect(onSub(header)).toBe(true);
  });

  it("and swaps which side is inert", () => {
    const { header, trigger } = openMenu();
    click(trigger);
    expect(sub()).not.toHaveAttribute("inert");
    expect(linksNav(header)).toHaveAttribute("inert");
  });

  it("puts focus on Back, the first thing on the new side", () => {
    const { trigger } = openMenu();
    click(trigger);
    expect(back()).toHaveFocus();
  });

  it("without scrolling to it: its row has no height yet, and the browser would centre it there", () => {
    const { trigger } = openMenu();
    const focus = jest.spyOn(HTMLElement.prototype, "focus");
    click(trigger);
    fireEvent.click(back());
    expect(focus.mock.contexts).toEqual([back(), trigger]);
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }], [{ preventScroll: true }]]);
    focus.mockRestore();
  });

  it("and the solutions always arrive at their start, wherever they were left", () => {
    const { trigger } = openMenu();
    const list = back().parentElement!;
    click(trigger);
    list.scrollTop = 90;
    fireEvent.click(back());
    // Left as they are on the way out: they are still sliding away.
    expect(list.scrollTop).toBe(90);
    click(trigger);
    expect(list.scrollTop).toBe(0);
  });

  it("the solutions are the links it is handed, as handed, reachable once shown", () => {
    const { trigger } = openMenu();
    click(trigger);
    expect(screen.getByRole("link", { name: "Garage" })).toHaveAttribute("href", "#solutions");
  });

  it("Back brings the links back and focus to Solutions", () => {
    const { header, trigger } = openMenu();
    click(trigger);
    fireEvent.click(back());
    expect(onSub(header)).toBe(false);
    expect(trigger).toHaveFocus();
    expect(linksNav(header)).not.toHaveAttribute("inert");
  });

  it("the Solutions button says whether its solutions are showing", () => {
    const { trigger } = openMenu();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("never opens the desktop panel", () => {
    const { header, zone, trigger } = openMenu();
    fireEvent.pointerEnter(zone, { pointerType: "mouse" });
    act(() => trigger.focus());
    expect(isOpen(header)).toBe(false);
  });

  it("leaves other links alone", () => {
    const { header } = openMenu();
    expect(click(screen.getByRole("link", { name: "Pricing" }))).toBe(false);
    expect(onSub(header)).toBe(false);
  });

  it("a menu closed on the solutions opens next time on the links, once it has folded", () => {
    const { header, trigger } = openMenu();
    click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Close menu" }));
    expect(onSub(header)).toBe(true);
    fireEvent.transitionEnd(panelOf(header));
    expect(onSub(header)).toBe(false);
  });

  it("not while the menu is open", () => {
    const { header, trigger } = openMenu();
    click(trigger);
    fireEvent.transitionEnd(panelOf(header));
    expect(onSub(header)).toBe(true);
  });

  it("nor on a transition inside it, which bubbles up", () => {
    const { header, trigger } = openMenu();
    click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Close menu" }));
    fireEvent.transitionEnd(linksNav(header));
    expect(onSub(header)).toBe(true);
  });

  it("moves no focus when it resets on its own", () => {
    const { header, trigger } = openMenu();
    click(trigger);
    const toggle = screen.getByRole("button", { name: "Close menu" });
    act(() => toggle.focus());
    fireEvent.click(toggle);
    fireEvent.transitionEnd(panelOf(header));
    expect(toggle).toHaveFocus();
  });
});

/**
 * The phone menu itself, below lg: Escape and a press anywhere outside the
 * nav close it, as every other disclosure on a phone does.
 */
describe("NavShell: the phone menu", () => {
  beforeEach(() => {
    wide = false;
  });

  function openMenu() {
    const nav = renderNav();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(nav.header).toHaveAttribute("data-open");
    return nav;
  }

  it("Escape closes it and puts focus back on the toggle", () => {
    const { header } = openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(header).not.toHaveAttribute("data-open");
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus();
  });

  it("stays open on any other key", () => {
    const { header } = openMenu();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(header).toHaveAttribute("data-open");
  });

  it("closes on a press outside the nav, leaving focus to the press", () => {
    const { header } = openMenu();
    const elsewhere = screen.getByRole("button", { name: "elsewhere on the page" });
    fireEvent.pointerDown(elsewhere);
    expect(header).not.toHaveAttribute("data-open");
    expect(screen.getByRole("button", { name: "Open menu" })).not.toHaveFocus();
  });

  it("stays open on a press inside the nav, the bar included", () => {
    const { header } = openMenu();
    fireEvent.pointerDown(screen.getByRole("link", { name: "Pricing" }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Close menu" }));
    expect(header).toHaveAttribute("data-open");
  });

  /**
   * A link to the page already open changes no path, so the close a new page
   * brings never comes: the page went to its top under the menu (2026-12-21).
   * jsdom would try to follow the link, so the document cancels it, after
   * NavShell has heard the press.
   */
  describe("a press on one of its links", () => {
    const stay = (event: Event) => event.preventDefault();
    beforeEach(() => {
      window.history.pushState({}, "", "/pricing");
      document.addEventListener("click", stay);
    });
    afterEach(() => {
      document.removeEventListener("click", stay);
      window.history.pushState({}, "", "/");
    });

    it("closes it when the link is to the page already open", () => {
      const { header } = openMenu();
      click(screen.getByRole("link", { name: "Pricing" }));
      expect(header).not.toHaveAttribute("data-open");
    });

    it.each([
      ["to another page, which closes it as it arrives", "Book"],
      ["to a place on the page", "Cameras"],
    ])("leaves it open for a link %s", (_, name) => {
      const { header } = openMenu();
      click(screen.getByRole("link", { name, hidden: true }));
      expect(header).toHaveAttribute("data-open");
    });
  });
});

/**
 * A new page closes the phone menu (found 2026-11-15): following one of its
 * links used to leave it open over the page it opened. The address is what
 * says a page changed, so a link, a solution's opening and the browser's own
 * back all close it alike.
 */
describe("NavShell: a new page", () => {
  beforeEach(() => {
    wide = false;
  });

  const toggle = () => screen.getByRole("button", { name: /menu$/ });

  function openOn(path: string) {
    mockPathname = path;
    const nav = renderNav();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    return nav;
  }

  /** The router moves to `path`: NavShell renders again under it. */
  function navigate(nav: ReturnType<typeof renderNav>, path: string, solutions = "Garage") {
    mockPathname = path;
    nav.rerender(
      <>
        <NavShell
          brandMark={<span>mark</span>}
          brandFull={<span>full</span>}
          links={
            <ul>
              <li data-menu-zone>
                <a href="#solutions">Solutions</a>
              </li>
            </ul>
          }
          solutions={<a href="#solutions">{solutions}</a>}
          cta={<a href="/contact">Book</a>}
          footer={<span>foot</span>}
          inverse={<span>light copy</span>}
        />
        <button type="button">elsewhere on the page</button>
      </>,
    );
  }

  it("closes the phone menu", () => {
    const nav = openOn("/about");
    expect(nav.header).toHaveAttribute("data-open");
    navigate(nav, "/pricing");
    expect(nav.header).not.toHaveAttribute("data-open");
    expect(toggle()).toHaveAccessibleName("Open menu");
  });

  it("closes it from the solutions too", () => {
    const nav = openOn("/about");
    click(nav.trigger);
    expect(onSub(nav.header)).toBe(true);
    navigate(nav, "/solutions/cameras");
    expect(nav.header).not.toHaveAttribute("data-open");
  });

  it("leaves an open menu open while the page stays the same", () => {
    const nav = openOn("/about");
    navigate(nav, "/about");
    expect(nav.header).toHaveAttribute("data-open");
  });

  it("does not open a closed one", () => {
    mockPathname = "/about";
    const nav = renderNav();
    navigate(nav, "/pricing");
    expect(nav.header).not.toHaveAttribute("data-open");
  });

  it("closes it again on the page after", () => {
    const nav = openOn("/about");
    navigate(nav, "/pricing");
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(nav.header).toHaveAttribute("data-open");
    navigate(nav, "/contact");
    expect(nav.header).not.toHaveAttribute("data-open");
  });

  it("can be opened on the new page", () => {
    const nav = openOn("/about");
    navigate(nav, "/pricing");
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(nav.header).toHaveAttribute("data-open");
  });
});
