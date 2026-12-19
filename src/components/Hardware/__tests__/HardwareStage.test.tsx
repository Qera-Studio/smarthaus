import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { altFor } from "../../../lib/picture-alt";
import type { HardwareItem } from "../../../sanity/types";
import {
  HardwareStage,
  SWIPE_MIN_PX,
  WHEEL_QUIET_MS,
  WHEEL_RISE_PX,
  WHEEL_STEP_PX,
} from "../HardwareStage";

/**
 * The hardware carousel's behaviour: which slide is shown, which way it
 * travels, and what moves it (tabs, keyboard, the two arrows, a sideways
 * swipe, and the 5s timer, back on 2026-12-14 with its pause button, the
 * current tab alone showing its name). Appearance is not asserted here:
 * jsdom applies no CSS, so the vertical push is covered in
 * e2e/hardware.spec.ts.
 *
 * jsdom has no IntersectionObserver, no matchMedia and no Element.scrollTo,
 * so each is stubbed per test: what the component does with them is what is
 * under test.
 */

const ITEMS: readonly HardwareItem[] = ["Cameras", "Smart lock", "Curtains"].map((title, i) => ({
  id: `item-${i}`,
  title,
  description: `${title} description`,
  cta: `View ${title.toLowerCase()}`,
  href: `/solutions/${["cameras", "smart-lock", "curtains"][i]}`,
  icon: (["cctv.svg", "smartLock.svg", "curtains.svg"] as const)[i]!,
  image: { src: `image-${i}.avif`, width: 1600, height: 1200, alt: `${title} render` },
}));

// jsdom has no PointerEvent, and without one fireEvent falls back to a plain
// Event that drops clientX, pointerId and pointerType: every swipe would be
// NaN pixels long. A MouseEvent carries the coordinates; this adds the two
// pointer fields the component reads.
class FakePointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "";
  }
}

beforeAll(() => {
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: FakePointerEvent });
});

type IoCallback = (entries: { isIntersecting: boolean }[]) => void;

let reduced = false;
let scrollTo: jest.Mock;
let ioCallback: IoCallback | undefined;
let disconnected = 0;
let mediaListener: (() => void) | undefined;
let mediaRemoved = 0;

beforeEach(() => {
  reduced = false;
  ioCallback = undefined;
  disconnected = 0;
  mediaListener = undefined;
  mediaRemoved = 0;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({
      get matches() {
        return reduced;
      },
      addEventListener: (_: string, fn: () => void) => {
        mediaListener = fn;
      },
      removeEventListener: () => {
        mediaRemoved += 1;
      },
    }),
  });

  class FakeIntersectionObserver {
    constructor(callback: IoCallback) {
      ioCallback = callback;
    }
    observe() {}
    disconnect() {
      disconnected += 1;
    }
  }
  Object.defineProperty(window, "IntersectionObserver", {
    configurable: true,
    value: FakeIntersectionObserver,
  });

  scrollTo = jest.fn();
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: scrollTo });
});

const tab = (name: string) => screen.getByRole("tab", { name });
const panel = (i: number) => document.getElementById(`hardware-panel-item-${i}`)!;
const root = () => document.querySelector("[data-direction]")!;
const stage = () => panel(0).parentElement!;
const progress = () => document.querySelector("[data-running]");
const PAUSE = "Pause automatic advance";
const selected = () =>
  screen.getAllByRole("tab").findIndex((t) => t.getAttribute("aria-selected") === "true");

function swipe(dx: number, dy = 0, opts: { pointerType?: string; upId?: number } = {}) {
  const { pointerType = "touch", upId = 1 } = opts;
  fireEvent.pointerDown(stage(), { pointerId: 1, pointerType, clientX: 200, clientY: 300 });
  fireEvent.pointerUp(stage(), {
    pointerId: upId,
    pointerType,
    clientX: 200 + dx,
    clientY: 300 + dy,
  });
}

describe("HardwareStage", () => {
  describe("initial state", () => {
    it("selects the first tab and shows its panel only", () => {
      render(<HardwareStage items={ITEMS} />);
      expect(tab("Cameras")).toHaveAttribute("aria-selected", "true");
      expect(tab("Cameras")).toHaveAttribute("tabindex", "0");
      expect(tab("Smart lock")).toHaveAttribute("tabindex", "-1");
      expect(panel(0)).toHaveAttribute("data-state", "active");
      expect(panel(1)).not.toHaveAttribute("data-state");
    });

    it("loads every picture lazily, icons and slides, the first slide too", () => {
      // React puts an eager <img> in the head as a preload, and this section
      // is far down the homepage: eleven preloads competed with the hero's
      // ground until 2026-12-04.
      const { container } = render(<HardwareStage items={ITEMS} />);
      const pictures = [...container.querySelectorAll("img")];
      // A tab icon, a slide icon and a slide picture per item.
      expect(pictures).toHaveLength(ITEMS.length * 3);
      for (const picture of pictures) expect(picture).toHaveAttribute("loading", "lazy");
    });

    it("sizes every icon in its markup, so nothing moves as it loads", () => {
      const { container } = render(<HardwareStage items={ITEMS} />);
      const icons = [...container.querySelectorAll('img[src^="/hero/hardware/icons/"]')];
      expect(icons).toHaveLength(ITEMS.length * 2);
      const sizes = icons.map((icon) => [icon.getAttribute("width"), icon.getAttribute("height")]);
      expect(new Set(sizes.map(([w, h]) => `${w}x${h}`))).toEqual(new Set(["16x16", "40x40"]));
    });

    it("renders every slide's copy in the HTML, visible or not", () => {
      render(<HardwareStage items={ITEMS} />);
      for (const item of ITEMS) {
        expect(screen.getByRole("heading", { level: 3, name: item.title })).toBeInTheDocument();
      }
    });

    it("labels the tablist and ties every tab to its panel", () => {
      render(<HardwareStage items={ITEMS} />);
      expect(screen.getByRole("tablist", { name: "Components" })).toBeInTheDocument();
      ITEMS.forEach((item, i) => {
        expect(tab(item.title)).toHaveAttribute("aria-controls", `hardware-panel-item-${i}`);
        expect(panel(i)).toHaveAttribute("aria-labelledby", `hardware-tab-item-${i}`);
      });
    });
  });

  describe("the icons", () => {
    // No picture on the site is decoration (2026-12-03): each icon says what
    // it shows, in the tab bar and on its slide alike.
    it("describes each slide's icon", () => {
      render(<HardwareStage items={ITEMS} />);
      for (const panel of screen.getAllByRole("tabpanel", { hidden: true })) {
        const index = Number(panel.id.replace(/\D+/g, ""));
        expect(panel.querySelector("img[width='40']")).toHaveAttribute(
          "alt",
          altFor(ITEMS[index]!.icon),
        );
      }
    });

    it("describes each tab's icon, while the tab keeps the slide's name", () => {
      render(<HardwareStage items={ITEMS} />);
      screen.getAllByRole("tab").forEach((tab, i) => {
        expect(tab).toHaveAccessibleName(ITEMS[i]!.title);
        expect(tab.querySelector("img")).toHaveAttribute("alt", altFor(ITEMS[i]!.icon));
      });
    });

    it("shows each tab's name beside its icon, the same words it is named by", () => {
      render(<HardwareStage items={ITEMS} />);
      screen.getAllByRole("tab").forEach((tab, i) => {
        expect(tab).toHaveTextContent(ITEMS[i]!.title);
      });
    });

    it("refuses an icon with no words, rather than ship it without", () => {
      const unknown = [{ ...ITEMS[0]!, icon: "unknown.svg" }];
      expect(() => render(<HardwareStage items={unknown} />)).toThrow(/No alt text/);
    });
  });

  describe("each slide's CTA", () => {
    it("links each component to its own solution page", () => {
      render(<HardwareStage items={ITEMS} />);
      ITEMS.forEach((item, i) => {
        const link = within(panel(i)).getByRole("link", { name: item.cta, hidden: true });
        expect(link).toHaveAttribute("href", item.href);
      });
    });

    it("shows no button for a component without a page, as production's until the merge", () => {
      const bare = ITEMS.map((item) => ({ ...item, href: undefined }));
      render(<HardwareStage items={bare} />);
      expect(within(panel(0)).queryByRole("link", { hidden: true })).toBeNull();
    });

    it("sits under the description, last in the copy column", () => {
      render(<HardwareStage items={ITEMS} />);
      ITEMS.forEach((item, i) => {
        const body = within(panel(i)).getByText(item.description);
        const link = within(panel(i)).getByRole("link", { name: item.cta, hidden: true });
        expect(body.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        const column = body.parentElement as HTMLElement;
        expect(column.lastElementChild).toContainElement(link);
      });
    });

    it("is not inside the picture, so the image stays a picture", () => {
      render(<HardwareStage items={ITEMS} />);
      const img = within(panel(0)).getByRole("img", { name: `${ITEMS[0]!.title} render` });
      expect(img.closest("div")).not.toContainElement(
        within(panel(0)).getByRole("link", { name: ITEMS[0]!.cta }),
      );
    });
  });

  describe("the arrow buttons", () => {
    it("puts the tabs first in the bar, then previous, next and pause (Shivanshu, 2026-12-15)", () => {
      render(<HardwareStage items={ITEMS} />);
      const pill = screen.getByRole("tablist").parentElement!;
      const bar = pill.parentElement!;
      expect(bar.firstElementChild).toBe(pill);
      const buttons = Array.from(bar.children).filter((el) => el.tagName === "BUTTON");
      expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
        "Previous component",
        "Next component",
        PAUSE,
      ]);
      expect(bar.children).toHaveLength(4);
    });

    it("plays nothing on load: the first slide is simply there until the visitor changes it", () => {
      const { container } = render(<HardwareStage items={ITEMS} />);
      expect(container.firstElementChild).not.toHaveAttribute("data-direction");
      expect(container.querySelector('[data-state="active"]')).toBeInTheDocument();
      expect(container.querySelector('[data-state="leaving"]')).toBeNull();
    });

    it("next steps forward and travels up from below", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(screen.getByRole("button", { name: "Next component" }));
      expect(selected()).toBe(1);
      expect(root()).toHaveAttribute("data-direction", "next");
    });

    it("previous steps back and travels down from above", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(tab("Curtains"));
      fireEvent.click(screen.getByRole("button", { name: "Previous component" }));
      expect(selected()).toBe(1);
      expect(root()).toHaveAttribute("data-direction", "prev");
    });

    it("next wraps from the last slide to the first, still travelling as next", () => {
      // Picking the direction from the index would call 2 -> 0 a "prev" and
      // run the wrap backwards.
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(tab("Curtains"));
      fireEvent.click(screen.getByRole("button", { name: "Next component" }));
      expect(selected()).toBe(0);
      expect(root()).toHaveAttribute("data-direction", "next");
    });

    it("previous wraps from the first slide to the last, still travelling as prev", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(screen.getByRole("button", { name: "Previous component" }));
      expect(selected()).toBe(2);
      expect(root()).toHaveAttribute("data-direction", "prev");
    });

    it("are plain buttons outside the tablist's roving tab order", () => {
      render(<HardwareStage items={ITEMS} />);
      for (const name of ["Previous component", "Next component"]) {
        const button = screen.getByRole("button", { name });
        expect(button).toHaveAttribute("type", "button");
        expect(button).not.toHaveAttribute("tabindex");
        expect(screen.getByRole("tablist")).not.toContainElement(button);
      }
    });

    it("stay available under reduced motion, where there is no pause", () => {
      reduced = true;
      render(<HardwareStage items={ITEMS} />);
      expect(screen.queryByRole("button", { name: PAUSE })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Next component" }));
      expect(selected()).toBe(1);
    });
  });

  describe("swipe", () => {
    it("a leftward swipe goes to the next slide", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-(SWIPE_MIN_PX + 20));
      expect(selected()).toBe(1);
      expect(root()).toHaveAttribute("data-direction", "next");
    });

    it("a rightward swipe goes to the previous slide", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(SWIPE_MIN_PX + 20);
      expect(selected()).toBe(2);
      expect(root()).toHaveAttribute("data-direction", "prev");
    });

    it("counts a swipe of exactly the threshold", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-SWIPE_MIN_PX);
      expect(selected()).toBe(1);
    });

    it("ignores a movement shorter than the threshold, which is a tap", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-(SWIPE_MIN_PX - 1));
      expect(selected()).toBe(0);
    });

    it("ignores a gesture more vertical than horizontal, which is a scroll", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-(SWIPE_MIN_PX + 20), SWIPE_MIN_PX + 40);
      expect(selected()).toBe(0);
    });

    it("ignores an exactly diagonal gesture", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-(SWIPE_MIN_PX + 20), SWIPE_MIN_PX + 20);
      expect(selected()).toBe(0);
    });

    it("works for a pen as well as a finger", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-(SWIPE_MIN_PX + 20), 0, { pointerType: "pen" });
      expect(selected()).toBe(1);
    });

    it("ignores a mouse drag, which the image's own drag would take", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-(SWIPE_MIN_PX + 20), 0, { pointerType: "mouse" });
      expect(selected()).toBe(0);
    });

    it("ignores a lift from a different pointer than the one that went down", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-(SWIPE_MIN_PX + 20), 0, { upId: 2 });
      expect(selected()).toBe(0);
    });

    it("ignores a lift with no press before it", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: "touch", clientX: 0 });
      expect(selected()).toBe(0);
    });

    it("drops the gesture when the browser cancels it for a scroll", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.pointerDown(stage(), {
        pointerId: 1,
        pointerType: "touch",
        clientX: 200,
        clientY: 300,
      });
      fireEvent.pointerCancel(stage(), { pointerId: 1 });
      fireEvent.pointerUp(stage(), {
        pointerId: 1,
        pointerType: "touch",
        clientX: 100,
        clientY: 300,
      });
      expect(selected()).toBe(0);
    });

    it("forgets the press once lifted, so a later lift alone does nothing", () => {
      render(<HardwareStage items={ITEMS} />);
      swipe(-(SWIPE_MIN_PX + 20));
      fireEvent.pointerUp(stage(), {
        pointerId: 1,
        pointerType: "touch",
        clientX: 0,
        clientY: 300,
      });
      expect(selected()).toBe(1);
    });
  });

  describe("trackpad swipe", () => {
    // A two-finger swipe arrives as wheel events. Left alone the browser reads
    // a sideways one as back or forward and leaves the page.
    function wheel(deltaX: number, deltaY = 0, target: Element = stage()) {
      const event = new WheelEvent("wheel", { deltaX, deltaY, bubbles: true, cancelable: true });
      act(() => {
        target.dispatchEvent(event);
      });
      return event;
    }

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("a sideways gesture steps once and is kept from the browser", () => {
      render(<HardwareStage items={ITEMS} />);
      const event = wheel(WHEEL_STEP_PX);
      expect(event.defaultPrevented).toBe(true);
      expect(selected()).toBe(1);
    });

    it("a gesture the other way goes back, wrapping", () => {
      render(<HardwareStage items={ITEMS} />);
      wheel(-WHEEL_STEP_PX);
      expect(selected()).toBe(ITEMS.length - 1);
    });

    it("sums small deltas, as a trackpad reports them", () => {
      render(<HardwareStage items={ITEMS} />);
      const quarter = WHEEL_STEP_PX / 4;
      for (let i = 0; i < 3; i++) wheel(quarter);
      expect(selected()).toBe(0);
      wheel(quarter);
      expect(selected()).toBe(1);
    });

    it("moves one slide per gesture, however long the momentum runs", () => {
      render(<HardwareStage items={ITEMS} />);
      for (let i = 0; i < 20; i++) {
        const event = wheel(WHEEL_STEP_PX);
        // Still cancelled after the step, or the coast would navigate away.
        expect(event.defaultPrevented).toBe(true);
        act(() => {
          jest.advanceTimersByTime(WHEEL_QUIET_MS - 1);
        });
      }
      expect(selected()).toBe(1);
    });

    it("steps again once the wheel has gone quiet", () => {
      render(<HardwareStage items={ITEMS} />);
      wheel(WHEEL_STEP_PX);
      act(() => {
        jest.advanceTimersByTime(WHEEL_QUIET_MS);
      });
      wheel(WHEEL_STEP_PX);
      expect(selected()).toBe(2);
    });

    // Shaped like a real trackpad stream: a swipe ramps up, the coast after it
    // only decays, and no timer runs between them, because a quick second
    // flick lands before the coast has gone quiet (reported 2026-10-02: every
    // swipe after the first did nothing until the cursor was moved).
    const SWIPE = [4, 12, 24, 36];
    const COAST = [30, 22, 15, 9, 5, 3];
    const play = (deltas: number[], sign = 1) => deltas.forEach((d) => wheel(sign * d));

    it("steps again for a second swipe made during the first one's coast", () => {
      render(<HardwareStage items={ITEMS} />);
      play(SWIPE);
      play(COAST);
      expect(selected()).toBe(1);
      play(SWIPE);
      expect(selected()).toBe(2);
    });

    it("goes back for a swipe the other way made during the coast", () => {
      render(<HardwareStage items={ITEMS} />);
      play(SWIPE);
      play(COAST);
      play(SWIPE, -1);
      expect(selected()).toBe(0);
    });

    it("keeps a swipe that is still speeding up after its step to one slide", () => {
      render(<HardwareStage items={ITEMS} />);
      play([...SWIPE, 48, 60, 72]);
      play(COAST);
      expect(selected()).toBe(1);
    });

    it("does not read a coast that has not yet halved as a new swipe", () => {
      // A wobble near the peak is the same fingers, not fresh ones.
      render(<HardwareStage items={ITEMS} />);
      play(SWIPE);
      play([30, 20, 20 + WHEEL_RISE_PX, 26, 18]);
      expect(selected()).toBe(1);
    });

    it("needs a real climb over the coast's low, not jitter", () => {
      render(<HardwareStage items={ITEMS} />);
      play(SWIPE);
      play([18, 10, 4, 4 + WHEEL_RISE_PX - 1, 4]);
      expect(selected()).toBe(1);
    });

    it("cancels every event of the second swipe too", () => {
      render(<HardwareStage items={ITEMS} />);
      play(SWIPE);
      play(COAST);
      for (const d of SWIPE) expect(wheel(d).defaultPrevented).toBe(true);
    });

    it("leaves a vertical scroll to the page", () => {
      render(<HardwareStage items={ITEMS} />);
      const event = wheel(10, WHEEL_STEP_PX * 2);
      expect(event.defaultPrevented).toBe(false);
      expect(selected()).toBe(0);
    });

    it("takes the gesture over the icon bar too", () => {
      render(<HardwareStage items={ITEMS} />);
      const event = wheel(WHEEL_STEP_PX, 0, screen.getByRole("tablist"));
      expect(event.defaultPrevented).toBe(true);
      expect(selected()).toBe(1);
    });

    it("lets the tab strip scroll itself when it overflows", () => {
      render(<HardwareStage items={ITEMS} />);
      const strip = screen.getByRole("tablist");
      Object.defineProperty(strip, "scrollWidth", { configurable: true, value: 600 });
      Object.defineProperty(strip, "clientWidth", { configurable: true, value: 300 });
      const event = wheel(WHEEL_STEP_PX, 0, tab("Smart lock"));
      expect(event.defaultPrevented).toBe(false);
      expect(selected()).toBe(0);
    });

    it("stops listening when unmounted", () => {
      const { unmount, container } = render(<HardwareStage items={ITEMS} />);
      const el = container.firstElementChild!;
      unmount();
      const event = new WheelEvent("wheel", { deltaX: WHEEL_STEP_PX, cancelable: true });
      el.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });
  });

  describe("tabs and keyboard", () => {
    it("a click on a later tab travels as next, an earlier one as prev", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(tab("Curtains"));
      expect(root()).toHaveAttribute("data-direction", "next");
      fireEvent.click(tab("Cameras"));
      expect(root()).toHaveAttribute("data-direction", "prev");
      expect(selected()).toBe(0);
    });

    it("a click on the tab already shown changes nothing", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(tab("Cameras"));
      expect(panel(0)).toHaveAttribute("data-state", "active");
      expect(document.querySelector("[data-state='leaving']")).toBeNull();
    });

    it.each([
      ["ArrowRight", 1],
      ["ArrowDown", 1],
      ["ArrowLeft", 2],
      ["ArrowUp", 2],
      ["End", 2],
    ])("%s from the first tab selects and focuses tab %i", (key, expected) => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.keyDown(tab("Cameras"), { key });
      expect(selected()).toBe(expected);
      expect(screen.getAllByRole("tab")[expected]).toHaveFocus();
    });

    it("Home from a later tab goes back to the first", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(tab("Curtains"));
      fireEvent.keyDown(tab("Curtains"), { key: "Home" });
      expect(selected()).toBe(0);
    });

    it("leaves every other key to the browser", () => {
      render(<HardwareStage items={ITEMS} />);
      const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
      tab("Cameras").dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(selected()).toBe(0);
    });
  });

  describe("the push", () => {
    it("keeps the outgoing slide painted, and hidden from readers, until the incoming one lands", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(screen.getByRole("button", { name: "Next component" }));
      expect(panel(0)).toHaveAttribute("data-state", "leaving");
      expect(panel(0)).toHaveAttribute("aria-hidden", "true");
      expect(panel(1)).toHaveAttribute("data-state", "active");

      fireEvent.animationEnd(panel(1));
      expect(panel(0)).not.toHaveAttribute("data-state");
      expect(panel(0)).not.toHaveAttribute("aria-hidden");
    });

    it("the outgoing slide's own animation end does not release it", () => {
      // Both slides animate now and end together; only the incoming one's end
      // may clear the outgoing slide, or a slower outgoing frame would vanish.
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(screen.getByRole("button", { name: "Next component" }));
      fireEvent.animationEnd(panel(0));
      expect(panel(0)).toHaveAttribute("data-state", "leaving");
    });

    it("an animation ending inside a slide does not release it", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(screen.getByRole("button", { name: "Next component" }));
      fireEvent.animationEnd(panel(1).querySelector("h3")!);
      expect(panel(0)).toHaveAttribute("data-state", "leaving");
    });
  });

  describe("keeping the selected tab in view", () => {
    it("scrolls only the strip, smoothly, when the slide changes", () => {
      render(<HardwareStage items={ITEMS} />);
      scrollTo.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "Next component" }));
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo.mock.contexts[0]).toBe(screen.getByRole("tablist"));
      expect(scrollTo.mock.calls[0][0]).toMatchObject({ behavior: "smooth" });
    });

    it("jumps instead of gliding under reduced motion", () => {
      reduced = true;
      render(<HardwareStage items={ITEMS} />);
      scrollTo.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "Next component" }));
      expect(scrollTo.mock.calls[0][0]).toMatchObject({ behavior: "auto" });
    });

    it("has no tab to bring into view, and scrolls nothing, when there are no slides", () => {
      render(<HardwareStage items={[]} />);
      expect(screen.queryAllByRole("tab")).toHaveLength(0);
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });

  describe("the timer", () => {
    const pause = () => screen.getByRole("button", { name: PAUSE });

    it("draws its line in the selected tab only, under the name, hidden from readers", () => {
      render(<HardwareStage items={ITEMS} />);
      expect(document.querySelectorAll("[data-running]")).toHaveLength(1);
      expect(tab("Cameras")).toContainElement(progress() as HTMLElement);
      expect(progress()).toHaveAttribute("aria-hidden", "true");
      fireEvent.click(tab("Curtains"));
      expect(tab("Curtains")).toContainElement(progress() as HTMLElement);
    });

    it("runs only while the section is on screen", () => {
      render(<HardwareStage items={ITEMS} />);
      expect(progress()).toHaveAttribute("data-running", "false");
      act(() => ioCallback?.([{ isIntersecting: true }]));
      expect(progress()).toHaveAttribute("data-running", "true");
      act(() => ioCallback?.([{ isIntersecting: false }]));
      expect(progress()).toHaveAttribute("data-running", "false");
    });

    it("treats an empty entry list as off screen", () => {
      render(<HardwareStage items={ITEMS} />);
      act(() => ioCallback?.([]));
      expect(progress()).toHaveAttribute("data-running", "false");
    });

    it("moves to the next slide when its line comes round, travelling as next", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.animationIteration(progress()!);
      expect(selected()).toBe(1);
      expect(root()).toHaveAttribute("data-direction", "next");
    });

    it("moves on at each turn of the line, never at an end, which a loop never reaches", () => {
      render(<HardwareStage items={ITEMS} />);
      fireEvent.animationEnd(progress()!);
      expect(selected()).toBe(0);
      fireEvent.animationIteration(progress()!);
      expect(selected()).toBe(1);
    });

    it("wraps from the last slide to the first, still travelling as next", () => {
      // Picking the direction from the index would call 2 -> 0 a "prev" and
      // run the wrap backwards.
      render(<HardwareStage items={ITEMS} />);
      fireEvent.click(tab("Curtains"));
      fireEvent.animationIteration(progress()!);
      expect(selected()).toBe(0);
      expect(root()).toHaveAttribute("data-direction", "next");
    });

    it("never moves focus as it advances, and announces nothing", () => {
      const { container } = render(<HardwareStage items={ITEMS} />);
      tab("Cameras").focus();
      fireEvent.animationIteration(progress()!);
      expect(tab("Cameras")).toHaveFocus();
      expect(container.querySelector("[aria-live]")).toBeNull();
    });

    it("starts a fresh line for each slide", () => {
      render(<HardwareStage items={ITEMS} />);
      const first = progress();
      fireEvent.animationIteration(first!);
      expect(progress()).not.toBe(first);
    });

    it("the pause button stops it, and a second press starts it again", () => {
      render(<HardwareStage items={ITEMS} />);
      act(() => ioCallback?.([{ isIntersecting: true }]));
      fireEvent.click(pause());
      expect(pause()).toHaveAttribute("aria-pressed", "true");
      expect(progress()).toHaveAttribute("data-running", "false");
      fireEvent.click(pause());
      expect(pause()).toHaveAttribute("aria-pressed", "false");
      expect(progress()).toHaveAttribute("data-running", "true");
    });

    it("never exists under reduced motion, and so offers no pause", () => {
      reduced = true;
      render(<HardwareStage items={ITEMS} />);
      expect(progress()).toBeNull();
      expect(screen.queryByRole("button", { name: PAUSE })).toBeNull();
    });

    it("follows a change to the reduced-motion setting after mount", () => {
      render(<HardwareStage items={ITEMS} />);
      expect(progress()).not.toBeNull();
      reduced = true;
      act(() => mediaListener?.());
      expect(progress()).toBeNull();
      expect(screen.queryByRole("button", { name: PAUSE })).toBeNull();
    });

    it("stops observing and listening on unmount", () => {
      const { unmount } = render(<HardwareStage items={ITEMS} />);
      unmount();
      expect(disconnected).toBe(1);
      expect(mediaRemoved).toBe(1);
    });
  });
});

describe("the names", () => {
  // Every tab shows its name (Shivanshu, 2026-12-15) and is named by it
  // alone, without its icon's alt (WCAG 4.1.2 and 2.5.3).
  it("shows each tab's name, and names every tab by it", () => {
    render(<HardwareStage items={ITEMS} />);
    screen.getAllByRole("tab").forEach((tab, i) => {
      expect(tab).toHaveAccessibleName(ITEMS[i]!.title);
      expect(tab).toHaveTextContent(ITEMS[i]!.title);
    });
  });
});

describe("HardwareStage in Arabic", () => {
  // The tabs run right to left, so the next one is to the left: the arrow
  // keys, a swipe and a trackpad's sideways gesture all turn over. Up and
  // down do not (WAI-ARIA's tabs pattern).
  beforeEach(() => document.documentElement.setAttribute("dir", "rtl"));
  afterEach(() => document.documentElement.removeAttribute("dir"));

  it.each([
    ["ArrowLeft", 1],
    ["ArrowRight", 2],
    ["ArrowDown", 1],
    ["ArrowUp", 2],
  ])("%s from the first tab selects and focuses tab %i", (key, expected) => {
    render(<HardwareStage items={ITEMS} />);
    fireEvent.keyDown(tab("Cameras"), { key });
    expect(selected()).toBe(expected);
    expect(screen.getAllByRole("tab")[expected]).toHaveFocus();
  });

  it("a finger moving right brings the next slide in", () => {
    render(<HardwareStage items={ITEMS} />);
    swipe(120);
    expect(selected()).toBe(1);
  });

  it("a finger moving left goes back, wrapping to the last", () => {
    render(<HardwareStage items={ITEMS} />);
    swipe(-120);
    expect(selected()).toBe(ITEMS.length - 1);
  });

  it("a trackpad's sideways gesture steps the other way too", () => {
    jest.useFakeTimers();
    try {
      render(<HardwareStage items={ITEMS} />);
      const event = new WheelEvent("wheel", {
        deltaX: -WHEEL_STEP_PX,
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        stage().dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(true);
      expect(selected()).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
