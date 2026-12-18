import { StrictMode } from "react";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { DRIFT_RETURN_MS, GLIDE_END, GLIDE_TAU_MS, SCROLL_SPEED, planGlide } from "../glide";
import {
  DRAG_MIN_PX,
  FLING_WINDOW_MS,
  HOVER_EASE_MS,
  HOVER_RATE,
  REVEAL_GUTTER_PX,
  StripControls,
  TAG_INSET_PX,
} from "../StripControls";

/**
 * The strip's pause button, and the hand on the strip: a mouse or finger
 * drag and a sideways trackpad swipe move it. jsdom runs no CSS animation and
 * lays nothing out, so the track carries a stand-in animation (duration and
 * currentTime) and a width, and the strip a scrollLeft.
 */

const DURATION = 64_000;
// The track holds two copies; one copy is 1600px, so one pixel is 40ms.
const TRACK_WIDTH = 3200;
const MS_PER_PX = DURATION / (TRACK_WIDTH / 2);

// jsdom has no PointerEvent; without one fireEvent drops clientX and
// pointerId. Same shim as HardwareStage.test.tsx.
class FakePointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "";
  }
}

// Nor IntersectionObserver: the stand-in hands the test its callback, so a
// test says when the strip is on screen.
let onScreen: (visible: boolean) => void = () => {};
let observersDisconnected = 0;
class FakeIntersectionObserver {
  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    onScreen = (visible) => act(() => callback([{ isIntersecting: visible }]));
  }
  observe() {}
  disconnect() {
    observersDisconnected += 1;
  }
}

// Nor Element.animate or document.timeline: a scroll's glide is recorded as
// a run whose keyframes and options a test reads, and which it finishes.
const TIMELINE_NOW = 5_000;
type FakeRun = {
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  startTime: CSSNumberish | null;
  currentTime: number;
  cancel: jest.Mock;
  onfinish: (() => void) | null;
  /** The drift it glides over, for a test to read where it ends. */
  drift: { currentTime: number };
};

// Whether the screen is lg or wider; the scroll's glide asks. Wide unless a
// test says otherwise.
let wide = true;
const queries: string[] = [];

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => {
      queries.push(query);
      return { media: query, matches: wide };
    },
  });
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: FakePointerEvent });
  Object.defineProperty(window, "IntersectionObserver", {
    configurable: true,
    value: FakeIntersectionObserver,
  });
  Object.defineProperty(document, "timeline", {
    configurable: true,
    value: { currentTime: TIMELINE_NOW },
  });
});

// jsdom has no hit test either: by default nothing is under the pointer.
beforeEach(() => {
  document.elementFromPoint = () => null;
  wide = true;
  queries.length = 0;
});

function setup({ animated = true, at = 0 }: { animated?: boolean; at?: number } = {}) {
  const utils = render(
    <section data-hero>
      <StripControls className="controls" buttonClassName="control" />
      <div data-hero-strip data-testid="strip">
        <div data-testid="track">
          <ul>
            <li>
              <a href="#cameras">View cameras</a>
            </li>
          </ul>
        </div>
      </div>
    </section>,
  );
  const strip = screen.getByTestId("strip");
  const track = screen.getByTestId("track");
  const animation = {
    currentTime: at,
    playState: "running",
    playbackRate: 1,
    updatePlaybackRate: jest.fn((rate: number) => {
      animation.playbackRate = rate;
    }),
    effect: { getComputedTiming: () => ({ duration: DURATION }) },
  };
  track.getAnimations = () => (animated ? [animation as unknown as Animation] : []);
  const runs: FakeRun[] = [];
  track.animate = ((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const run: FakeRun = {
      keyframes,
      options,
      startTime: null,
      currentTime: 0,
      cancel: jest.fn(),
      onfinish: null,
      drift: animation,
    };
    runs.push(run);
    return run as unknown as Animation;
  }) as unknown as typeof track.animate;
  track.getBoundingClientRect = () => ({ width: TRACK_WIDTH }) as DOMRect;
  strip.setPointerCapture = jest.fn();
  return {
    ...utils,
    strip,
    animation,
    runs,
    link: screen.getByRole("link", { name: "View cameras" }),
    pause: screen.getByRole("button", { name: "Pause the images" }),
  };
}

/** A strip with no track inside it yet, so nothing to animate. */
function bare() {
  render(
    <section data-hero>
      <StripControls />
      <div data-hero-strip data-testid="bare" />
    </section>,
  );
  return screen.getByTestId("bare");
}

/** A press at x, dragged to each of the later xs, then released. */
function drag(target: Element, xs: number[], init: PointerEventInit = {}) {
  const [first, ...rest] = xs;
  fireEvent.pointerDown(target, { pointerId: 1, button: 0, clientX: first, ...init });
  for (const x of rest) fireEvent.pointerMove(target, { pointerId: 1, clientX: x, ...init });
  fireEvent.pointerUp(target, { pointerId: 1, clientX: rest.at(-1) ?? first, ...init });
}

describe("StripControls", () => {
  describe("pause", () => {
    it("is the one button, small, with a hidden glyph", () => {
      const { pause } = setup();
      expect(screen.getAllByRole("button")).toEqual([pause]);
      expect(pause).toHaveAttribute("type", "button");
      expect(pause).toHaveClass("control");
      expect(pause.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
      expect(pause.querySelector("svg")).toHaveAttribute("width", "16");
    });

    it("has no arrows any more", () => {
      setup();
      expect(screen.queryByRole("button", { name: /Previous|Next/ })).toBeNull();
    });

    it("starts unpressed, with the strip running", () => {
      const { strip, pause } = setup();
      expect(pause).toHaveAttribute("aria-pressed", "false");
      expect(strip).not.toHaveAttribute("data-paused");
    });

    it("stops the strip on a press and starts it on a second", () => {
      const { strip, pause } = setup();
      fireEvent.click(pause);
      expect(pause).toHaveAttribute("aria-pressed", "true");
      expect(strip).toHaveAttribute("data-paused");
      fireEvent.click(pause);
      expect(pause).toHaveAttribute("aria-pressed", "false");
      expect(strip).not.toHaveAttribute("data-paused");
    });

    it("keeps its name and swaps its glyph", () => {
      const { pause } = setup();
      const glyph = () => pause.querySelector("path")?.getAttribute("d");
      const running = glyph();
      fireEvent.click(pause);
      expect(pause).toHaveAccessibleName("Pause the images");
      expect(glyph()).not.toBe(running);
    });

    it("is marked for the stylesheet to hide under reduced motion", () => {
      const { pause } = setup();
      expect(pause).toHaveAttribute("data-pause");
    });
  });

  describe("dragging, with the strip animating", () => {
    it("moves the strip with the hand: left is forward in the pass", () => {
      const { strip, animation } = setup({ at: 10_000 });
      drag(strip, [500, 450, 400]);
      expect(animation.currentTime).toBeCloseTo(10_000 + 100 * MS_PER_PX);
    });

    it("dragging right runs the pass backwards", () => {
      const { strip, animation } = setup({ at: 10_000 });
      drag(strip, [400, 460]);
      expect(animation.currentTime).toBeCloseTo(10_000 - 60 * MS_PER_PX);
    });

    it("wraps below zero into the end of the pass, the same picture", () => {
      const { strip, animation } = setup({ at: 0 });
      drag(strip, [400, 450]);
      expect(animation.currentTime).toBeCloseTo(DURATION - 50 * MS_PER_PX);
    });

    it("wraps past the end of a pass back to its start", () => {
      const { strip, animation } = setup({ at: DURATION - 10 * MS_PER_PX });
      drag(strip, [500, 470]);
      expect(animation.currentTime).toBeCloseTo(20 * MS_PER_PX);
    });

    it("ignores a wobble shorter than DRAG_MIN_PX", () => {
      const { strip, animation } = setup({ at: 10_000 });
      drag(strip, [500, 500 - (DRAG_MIN_PX - 1)]);
      expect(animation.currentTime).toBe(10_000);
      expect(strip.setPointerCapture).not.toHaveBeenCalled();
    });

    it("holds the strip still under the hand, and lets it go after", () => {
      const { strip } = setup();
      fireEvent.pointerDown(strip, { pointerId: 1, button: 0, clientX: 500 });
      fireEvent.pointerMove(strip, { pointerId: 1, clientX: 450 });
      expect(strip).toHaveAttribute("data-dragging");
      expect(strip.setPointerCapture).toHaveBeenCalledWith(1);
      fireEvent.pointerUp(strip, { pointerId: 1, clientX: 450 });
      expect(strip).not.toHaveAttribute("data-dragging");
    });

    it("lets go when the browser takes the gesture", () => {
      const { strip } = setup();
      fireEvent.pointerDown(strip, { pointerId: 1, button: 0, clientX: 500 });
      fireEvent.pointerMove(strip, { pointerId: 1, clientX: 450 });
      fireEvent.pointerCancel(strip, { pointerId: 1 });
      expect(strip).not.toHaveAttribute("data-dragging");
    });

    it("ignores a right or middle button", () => {
      const { strip, animation } = setup({ at: 10_000 });
      drag(strip, [500, 400], { button: 2 });
      expect(animation.currentTime).toBe(10_000);
    });

    it("follows the hand off the strip, over whatever covers it", () => {
      // Found 2026-10-28: a drag that crossed the consent banner before the
      // threshold lost every move to the banner and never started.
      const { strip, animation } = setup({ at: 10_000 });
      const banner = document.createElement("div");
      document.body.append(banner);
      fireEvent.pointerDown(strip, { pointerId: 1, button: 0, clientX: 500 });
      fireEvent.pointerMove(banner, { pointerId: 1, clientX: 450 });
      fireEvent.pointerMove(banner, { pointerId: 1, clientX: 400 });
      fireEvent.pointerUp(banner, { pointerId: 1, clientX: 400 });
      expect(animation.currentTime).toBeCloseTo(10_000 + 100 * MS_PER_PX);
      expect(strip).not.toHaveAttribute("data-dragging");
      banner.remove();
    });

    it("stops following once the press is released", () => {
      const { strip, animation } = setup({ at: 10_000 });
      drag(strip, [500, 450]);
      const after = animation.currentTime;
      fireEvent.pointerMove(document.body, { pointerId: 1, clientX: 100 });
      expect(animation.currentTime).toBe(after);
    });

    it("ignores a second pointer's moves", () => {
      const { strip, animation } = setup({ at: 10_000 });
      fireEvent.pointerDown(strip, { pointerId: 1, button: 0, clientX: 500 });
      fireEvent.pointerMove(strip, { pointerId: 2, clientX: 300 });
      expect(animation.currentTime).toBe(10_000);
    });

    it("keeps dragging when a second pointer lifts", () => {
      const { strip, animation } = setup({ at: 10_000 });
      fireEvent.pointerDown(strip, { pointerId: 1, button: 0, clientX: 500 });
      fireEvent.pointerMove(strip, { pointerId: 1, clientX: 450 });
      fireEvent.pointerUp(strip, { pointerId: 2, clientX: 300 });
      expect(strip).toHaveAttribute("data-dragging");
      fireEvent.pointerMove(strip, { pointerId: 1, clientX: 400 });
      expect(animation.currentTime).toBeCloseTo(10_000 + 100 * MS_PER_PX);
      fireEvent.pointerUp(strip, { pointerId: 1, clientX: 400 });
    });

    it("counts from the pass's start on a drift that has no time yet", () => {
      const { strip, animation } = setup();
      Object.assign(animation, { currentTime: null });
      drag(strip, [500, 450]);
      expect(animation.currentTime).toBeCloseTo(50 * MS_PER_PX);
    });
  });

  describe("a card's link", () => {
    const click = (link: Element) => {
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      link.dispatchEvent(event);
      return event;
    };

    it("opens on a plain click", () => {
      const { link } = setup();
      expect(click(link).defaultPrevented).toBe(false);
    });

    it("does not open when a drag ended on it", () => {
      const { strip, link } = setup();
      drag(strip, [500, 400]);
      expect(click(link).defaultPrevented).toBe(true);
    });

    it("opens again on the next plain click after a drag", () => {
      const { strip, link } = setup();
      drag(strip, [500, 400]);
      click(link);
      fireEvent.pointerDown(strip, { pointerId: 1, button: 0, clientX: 500 });
      fireEvent.pointerUp(strip, { pointerId: 1, clientX: 500 });
      expect(click(link).defaultPrevented).toBe(false);
    });
  });

  describe("a trackpad", () => {
    const wheel = (target: Element, deltaX: number, deltaY: number) => {
      const event = new WheelEvent("wheel", { deltaX, deltaY, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event;
    };

    it("swiped sideways moves the strip and keeps the page still", () => {
      const { strip, animation } = setup({ at: 10_000 });
      const event = wheel(strip, 30, 2);
      expect(animation.currentTime).toBeCloseTo(10_000 + 30 * MS_PER_PX);
      expect(event.defaultPrevented).toBe(true);
    });

    it("swiped up or down is left to the page", () => {
      const { strip, animation } = setup({ at: 10_000 });
      const event = wheel(strip, 3, 40);
      expect(animation.currentTime).toBe(10_000);
      expect(event.defaultPrevented).toBe(false);
    });
  });

  describe("under reduced motion, with no animation", () => {
    it("a drag scrolls the strip instead", () => {
      const { strip } = setup({ animated: false });
      strip.scrollLeft = 200;
      drag(strip, [500, 440]);
      expect(strip.scrollLeft).toBe(260);
    });

    it("a sideways swipe scrolls it too", () => {
      const { strip } = setup({ animated: false });
      strip.scrollLeft = 200;
      strip.dispatchEvent(
        new WheelEvent("wheel", { deltaX: 50, deltaY: 0, bubbles: true, cancelable: true }),
      );
      expect(strip.scrollLeft).toBe(250);
    });

    it("as does a drag on a strip with no track yet", () => {
      const strip = bare();
      strip.scrollLeft = 200;
      drag(strip, [500, 440]);
      expect(strip.scrollLeft).toBe(260);
    });
  });

  describe("keyboard focus on a card off screen", () => {
    // A 360px screen, and a card wherever each test puts it.
    function place(strip: HTMLElement, left: number, width = 200) {
      strip.getBoundingClientRect = () => ({ left: 0, right: 360, width: 360 }) as DOMRect;
      const card = strip.querySelector("li")!;
      card.getBoundingClientRect = () => ({ left, right: left + width, width }) as DOMRect;
      return card;
    }

    // Synchronous: the reveal happens in the focus event, before the browser
    // would scroll anything.
    const focusCard = (link: HTMLElement) => link.focus();

    it("brings a card past the right edge fully in, a gutter from the edge", () => {
      const { strip, animation, link } = setup({ at: 10_000 });
      place(strip, 300);
      focusCard(link);
      // Its right edge was 500; it goes to 360 - gutter, so 156px left.
      const moved = 500 - (360 - REVEAL_GUTTER_PX);
      expect(animation.currentTime).toBeCloseTo(10_000 + moved * MS_PER_PX);
    });

    it("brings a card past the left edge fully in", () => {
      const { strip, animation, link } = setup({ at: 10_000 });
      place(strip, -120);
      focusCard(link);
      const moved = REVEAL_GUTTER_PX - -120;
      expect(animation.currentTime).toBeCloseTo(10_000 - moved * MS_PER_PX);
    });

    it("lines a card wider than the gap up by its start edge", () => {
      const { strip, animation, link } = setup({ at: 10_000 });
      place(strip, 40, 348);
      focusCard(link);
      const moved = REVEAL_GUTTER_PX - 40;
      expect(animation.currentTime).toBeCloseTo(10_000 - moved * MS_PER_PX);
    });

    it("never wraps a reveal round the pass: it stops at the pass's start", () => {
      // Found 2026-10-28: near the start of a pass, a small nudge right
      // wrapped to the end, where the first copy (the focusable one) sits a
      // whole copy's width off screen.
      const { strip, animation, link } = setup({ at: 5 * MS_PER_PX });
      place(strip, -10);
      focusCard(link);
      expect(animation.currentTime).toBe(0);
    });

    it("nor past its end", () => {
      const { strip, animation, link } = setup({ at: DURATION - 5 * MS_PER_PX });
      place(strip, 300);
      focusCard(link);
      expect(animation.currentTime).toBe(DURATION - 1);
    });

    // An animation's currentTime runs on past one pass after a minute on the
    // page, four passes on after four minutes. Clamped to the first
    // pass, a reveal threw the strip to that pass's end and the focused card
    // a whole copy's width off screen (CI, 2026-11-21, focus-visible.spec.ts).
    it("stays in the pass the strip is in, a minute on the page", () => {
      const { strip, animation, link } = setup({ at: DURATION + 10_000 });
      place(strip, -120);
      focusCard(link);
      const moved = REVEAL_GUTTER_PX - -120;
      expect(animation.currentTime).toBeCloseTo(DURATION + 10_000 - moved * MS_PER_PX);
    });

    it("stops at the start of that pass, four passes on", () => {
      const { strip, animation, link } = setup({ at: 4 * DURATION + 5 * MS_PER_PX });
      place(strip, -10);
      focusCard(link);
      expect(animation.currentTime).toBe(4 * DURATION);
    });

    it("and short of its end", () => {
      const { strip, animation, link } = setup({ at: 2 * DURATION - 5 * MS_PER_PX });
      place(strip, 300);
      focusCard(link);
      expect(animation.currentTime).toBe(2 * DURATION - 1);
    });

    it("a drag still wraps, since there the picture is all that matters", () => {
      const { strip, animation } = setup({ at: 5 * MS_PER_PX });
      drag(strip, [400, 420]);
      expect(animation.currentTime).toBeCloseTo(DURATION - 15 * MS_PER_PX);
    });

    it("leaves a card that is already in view where it is", () => {
      const { strip, animation, link } = setup({ at: 10_000 });
      place(strip, 60);
      focusCard(link);
      expect(animation.currentTime).toBe(10_000);
    });

    it("hands the browser's scroll to the animation and puts the scroll back to 0", () => {
      const { strip, animation, link } = setup({ at: 10_000 });
      place(strip, 60);
      strip.scrollLeft = 300;
      focusCard(link);
      expect(strip.scrollLeft).toBe(0);
      expect(animation.currentTime).toBeCloseTo(10_000 + 300 * MS_PER_PX);
    });

    it("does the same for a scroll that came from anywhere else", () => {
      const { strip, animation } = setup({ at: 10_000 });
      strip.scrollLeft = 120;
      fireEvent.scroll(strip);
      expect(strip.scrollLeft).toBe(0);
      expect(animation.currentTime).toBeCloseTo(10_000 + 120 * MS_PER_PX);
    });

    it("leaves a reduced-motion strip to the browser, which scrolls it properly", () => {
      const { strip, link } = setup({ animated: false });
      place(strip, 300);
      strip.scrollLeft = 300;
      focusCard(link);
      expect(strip.scrollLeft).toBe(300);
    });
  });

  describe("the card under the pointer", () => {
    // jsdom has no layout, so no hit test: the pointer's x picks the card.
    function cards() {
      const { strip, unmount } = setup();
      const list = strip.querySelector("ul")!;
      list.append(document.createElement("li"));
      const [a, b] = Array.from(list.children) as [Element, Element];
      let under: Element | null = a;
      document.elementFromPoint = jest.fn((x: number) => (x < 0 ? null : under));
      const moveUnder = (card: Element | null) => (under = card);
      return { strip, unmount, a, b, moveUnder };
    }

    it("tells the stylesheet hover is tracked here", () => {
      const { strip } = setup();
      expect(strip).toHaveAttribute("data-hand");
    });

    it("marks the card the mouse is over, and only that one", () => {
      const { strip, a, b, moveUnder } = cards();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      expect(a).toHaveAttribute("data-hover");
      moveUnder(b);
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 20, clientY: 10 });
      expect(b).toHaveAttribute("data-hover");
      expect(a).not.toHaveAttribute("data-hover");
    });

    it("moves the mark when a swipe carries a new card under a still pointer", () => {
      const { strip, a, b, moveUnder } = cards();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      moveUnder(b);
      fireEvent.wheel(strip, { deltaX: 120, deltaY: 0, clientX: 10, clientY: 10 });
      expect(b).toHaveAttribute("data-hover");
      expect(a).not.toHaveAttribute("data-hover");
    });

    it("moves it when a drag ends with another card under the hand", () => {
      const { strip, a, b, moveUnder } = cards();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 300, clientY: 10 });
      expect(a).toHaveAttribute("data-hover");
      moveUnder(b);
      drag(strip, [300, 200, 100], { pointerType: "mouse" });
      expect(b).toHaveAttribute("data-hover");
      expect(a).not.toHaveAttribute("data-hover");
    });

    it("clears it when the pointer leaves the strip", () => {
      const { strip, a } = cards();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      fireEvent.pointerLeave(strip);
      expect(a).not.toHaveAttribute("data-hover");
    });

    it("marks nothing for a finger, which has no hover", () => {
      const { strip, a } = cards();
      fireEvent.pointerMove(strip, { pointerType: "touch", clientX: 10, clientY: 10 });
      expect(a).not.toHaveAttribute("data-hover");
    });

    it("marks nothing outside the strip", () => {
      const { strip, a, moveUnder } = cards();
      moveUnder(document.body);
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      expect(a).not.toHaveAttribute("data-hover");
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: -1, clientY: 10 });
      expect(a).not.toHaveAttribute("data-hover");
    });

    it("takes its marks away when it unmounts", () => {
      const { strip, a, unmount } = cards();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      unmount();
      expect(a).not.toHaveAttribute("data-hover");
      expect(strip).not.toHaveAttribute("data-hand");
    });
  });

  // Shivanshu, 2026-12-13: a crawl under the pointer, in place of the stop.
  describe("the pace under a pointer", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    /** The strip with the pointer over its one card, or over what `under` says. */
    function hovering(under?: (strip: HTMLElement) => Element) {
      const view = setup();
      const card = view.strip.querySelector("li")!;
      document.elementFromPoint = () => under?.(view.strip) ?? card;
      return view;
    }
    const rates = (animation: { updatePlaybackRate: jest.Mock }) =>
      animation.updatePlaybackRate.mock.calls.map(([rate]) => rate as number);

    it("eases the drift down to HOVER_RATE, through its own rate, rather than braking", () => {
      const { strip, animation } = hovering();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS));
      const [first] = rates(animation);
      expect(first).toBeLessThan(1);
      expect(first).toBeGreaterThan(HOVER_RATE);
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 6));
      expect(animation.playbackRate).toBe(HOVER_RATE);
      // Falling all the way, never below.
      const seen = rates(animation);
      expect(seen).toEqual([...seen].sort((a, b) => b - a));
      expect(Math.min(...seen)).toBe(HOVER_RATE);
    });

    it("slows it over the gap between the cards as well, not only over a card", () => {
      const { strip, animation } = hovering((el) => el);
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 6));
      expect(animation.playbackRate).toBe(HOVER_RATE);
    });

    it("eases it back to its own pace once the pointer leaves", () => {
      const { strip, animation } = hovering();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 6));
      fireEvent.pointerLeave(strip);
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS));
      expect(animation.playbackRate).toBeGreaterThan(HOVER_RATE);
      expect(animation.playbackRate).toBeLessThan(1);
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 6));
      expect(animation.playbackRate).toBe(1);
    });

    it("runs no frames once the pointer has gone and the pace is back", () => {
      const { strip } = hovering();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      fireEvent.pointerLeave(strip);
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 10));
      expect(jest.getTimerCount()).toBe(0);
    });

    it("leaves it alone for a finger, which has no hover", () => {
      const { strip, animation } = hovering();
      fireEvent.pointerMove(strip, { pointerType: "touch", clientX: 10, clientY: 10 });
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 6));
      expect(animation.playbackRate).toBe(1);
    });

    it("leaves it alone where what is under the pointer is not the strip's", () => {
      const { strip, animation } = hovering(() => document.body);
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 6));
      expect(animation.playbackRate).toBe(1);
    });

    it("stops its frames when the hero goes", () => {
      const { strip, unmount } = hovering();
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      unmount();
      expect(jest.getTimerCount()).toBe(0);
    });

    it("runs on a strip with no track yet, and winds down once the pointer goes", () => {
      const strip = bare();
      document.elementFromPoint = () => strip;
      fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 10, clientY: 10 });
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 6));
      fireEvent.pointerLeave(strip);
      act(() => jest.advanceTimersByTime(HOVER_EASE_MS * 10));
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  describe("the tag that takes the pointer's place", () => {
    /**
     * One card, 400 by 300 at (100, 50), whose tag, 120 by 30, rests at its
     * foot 16px in, as the stylesheet puts it. `carry` moves the card as the
     * strip would.
     */
    function tagged() {
      const view = setup();
      const card = view.strip.querySelector("li")!;
      const tag = document.createElement("span");
      tag.setAttribute("data-tag", "");
      card.querySelector("a")!.append(tag);
      let box = { left: 100, top: 50, width: 400, height: 300 };
      card.getBoundingClientRect = () => box as DOMRect;
      tag.getBoundingClientRect = () =>
        ({ left: box.left + 16, top: box.top + 254, width: 120, height: 30 }) as DOMRect;
      document.elementFromPoint = () => card;
      const carry = (left: number) => (box = { ...box, left });
      const hover = (x: number, y: number) =>
        fireEvent.pointerMove(view.strip, { pointerType: "mouse", clientX: x, clientY: y });
      return { ...view, card, tag, carry, hover };
    }

    it("centres the tag on the pointer, moved from where it rests", () => {
      const { tag, hover } = tagged();
      hover(300, 200);
      // Its corner at (300 - 60, 200 - 15) on the screen: (140, 135) in the
      // card, from (16, 254) at rest.
      expect(tag.style.translate).toBe("124px -119px");
    });

    it("keeps it TAG_INSET_PX inside the card's edges", () => {
      const { tag, hover } = tagged();
      hover(101, 349);
      const x = TAG_INSET_PX - 16;
      const y = 300 - 30 - TAG_INSET_PX - 254;
      expect(tag.style.translate).toBe(`${x}px ${y}px`);
      hover(499, 51);
      expect(tag.style.translate).toBe(
        `${400 - 120 - TAG_INSET_PX - 16}px ${TAG_INSET_PX - 254}px`,
      );
    });

    it("keeps it under a still pointer while the strip carries the card", () => {
      jest.useFakeTimers();
      try {
        const { tag, hover, carry } = tagged();
        hover(300, 200);
        carry(60);
        act(() => jest.advanceTimersByTime(16));
        expect(tag.style.translate).toBe("164px -119px");
      } finally {
        jest.useRealTimers();
      }
    });

    /** The end of a transition on the tag, or its cancelling, as the browser fires it. */
    function faded(tag: Element, propertyName = "opacity", type = "transitionend") {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, "propertyName", { value: propertyName });
      fireEvent(tag, event);
    }

    // Sent back to rest as the pointer left, the tag showed at the card's
    // foot for the length of its fade (Shivanshu, 2026-12-14).
    it("leaves it where the pointer had it while it fades out", () => {
      const { strip, tag, card, hover } = tagged();
      hover(300, 200);
      fireEvent.pointerLeave(strip);
      expect(card).not.toHaveAttribute("data-hover");
      expect(tag.style.translate).toBe("124px -119px");
    });

    it("sends it back to rest once it has faded", () => {
      const { strip, tag, hover } = tagged();
      hover(300, 200);
      fireEvent.pointerLeave(strip);
      faded(tag);
      expect(tag.style.translate).toBe("");
    });

    // A card marked for a frame is let go before its tag's fade in has
    // begun, and the fade reversed where it began is cancelled, not ended.
    it("sends it back to rest when its fade is cut short", () => {
      const { strip, tag, hover } = tagged();
      hover(300, 200);
      fireEvent.pointerLeave(strip);
      faded(tag, "opacity", "transitioncancel");
      expect(tag.style.translate).toBe("");
    });

    it("keeps it with the pointer when the pointer coming back cuts its fade short", () => {
      const { strip, tag, card, hover } = tagged();
      hover(300, 200);
      fireEvent.pointerLeave(strip);
      hover(300, 200);
      expect(card).toHaveAttribute("data-hover");
      faded(tag, "opacity", "transitioncancel");
      expect(tag.style.translate).toBe("124px -119px");
    });

    it("waits for the fade, not any other transition's end", () => {
      const { strip, tag, hover } = tagged();
      hover(300, 200);
      fireEvent.pointerLeave(strip);
      faded(tag, "background-color");
      expect(tag.style.translate).toBe("124px -119px");
    });

    it("keeps it with the pointer if the pointer is back over its card", () => {
      const { tag, hover } = tagged();
      hover(300, 200);
      faded(tag);
      expect(tag.style.translate).toBe("124px -119px");
    });

    it("ignores the end of a transition on anything but a tag", () => {
      const { strip, tag, card, hover } = tagged();
      hover(300, 200);
      fireEvent.pointerLeave(strip);
      faded(card);
      expect(tag.style.translate).toBe("124px -119px");
    });

    it("measures a card come back to from its rest, though its last fade is still running", () => {
      const { strip, tag, hover } = tagged();
      hover(300, 200);
      fireEvent.pointerLeave(strip);
      // The rest is read while the translate is off, so the stale one is
      // never counted into the new one.
      let measuredWith: string | null = null;
      const rest = tag.getBoundingClientRect;
      tag.getBoundingClientRect = () => {
        measuredWith = tag.style.translate;
        return rest();
      };
      hover(200, 150);
      expect(measuredWith).toBe("");
      expect(tag.style.translate).toBe("24px -169px");
    });

    it("stops listening for the fade when the hero goes", () => {
      const { strip, tag, hover, unmount } = tagged();
      hover(300, 200);
      fireEvent.pointerLeave(strip);
      unmount();
      tag.style.translate = "1px 1px";
      faded(tag);
      expect(tag.style.translate).toBe("1px 1px");
    });

    it("moves no tag for a finger", () => {
      const { strip, tag } = tagged();
      fireEvent.pointerMove(strip, { pointerType: "touch", clientX: 300, clientY: 200 });
      expect(tag.style.translate).toBe("");
    });

    it("has nothing to move on a card with no link", () => {
      const { strip } = setup();
      const card = strip.querySelector("li")!;
      card.querySelector("a")!.remove();
      document.elementFromPoint = () => card;
      expect(() =>
        fireEvent.pointerMove(strip, { pointerType: "mouse", clientX: 300, clientY: 200 }),
      ).not.toThrow();
      expect(card).toHaveAttribute("data-hover");
    });

    it("sends it back to rest when the hero goes", () => {
      const { tag, hover, unmount } = tagged();
      hover(300, 200);
      unmount();
      expect(tag.style.translate).toBe("");
    });
  });

  it("stops the browser's own image drag from taking the gesture", () => {
    const { strip } = setup();
    const event = new Event("dragstart", { bubbles: true, cancelable: true });
    strip.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("lets go of the strip when it unmounts", () => {
    const { strip, animation, unmount } = setup({ at: 10_000 });
    unmount();
    drag(strip, [500, 400]);
    expect(animation.currentTime).toBe(10_000);
  });

  it("does not throw with no strip on the page", () => {
    render(<StripControls />);
    expect(() => fireEvent.click(screen.getByRole("button"))).not.toThrow();
  });

  describe("the page's scroll", () => {
    /** Scrolls the page to y and tells the listeners. */
    const scrollTo = (y: number) => {
      Object.defineProperty(window, "scrollY", { configurable: true, value: y });
      fireEvent.scroll(window);
    };
    /** A place on the drift's clock, within one pass. */
    const wrap = (at: number) => ((at % DURATION) + DURATION) % DURATION;
    /** Where a keyframe puts the strip, on the drift's clock, within one pass. */
    const placeOf = (frame: Keyframe | undefined) =>
      wrap((-Number.parseFloat(String(frame?.translate)) / 50) * DURATION);
    /** What GLIDE_END leaves off the end of a glide, on the drift's clock. */
    const TAIL = GLIDE_END * GLIDE_TAU_MS + 1;
    /** Plays a glide to its end, however late, and says where the drift is. */
    const finish = (run: FakeRun, lateBy = 0) => {
      run.currentTime = Number(run.options.duration) + lateBy;
      act(() => run.onfinish?.());
      return Number(run.drift.currentTime);
    };

    beforeEach(() => scrollTo(0));

    test("never jumps: a scroll starts a glide from where the strip is", () => {
      const { strip, animation, runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(100);
      expect(runs).toHaveLength(1);
      expect(runs[0]!.keyframes[0]).toEqual({ offset: 0, translate: "-7.8125% 0" });
      expect(animation.currentTime).toBe(10_000);
      expect(strip).toHaveAttribute("data-gliding");
    });

    test("starts it now, not at the next frame, so it picks up where the strip is", () => {
      const { runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(100);
      expect(runs[0]!.startTime).toBe(TIMELINE_NOW);
      expect(runs[0]!.options.fill).toBe("forwards");
    });

    test("over the whole glide it runs SCROLL_SPEED pixels for every pixel scrolled", () => {
      const { runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(300);
      const run = runs[0]!;
      // The drift runs on under it, at its own speed, for the glide's length.
      const expected = wrap(10_000 + Number(run.options.duration) + 300 * SCROLL_SPEED * MS_PER_PX);
      expect(Math.abs(finish(run) - expected)).toBeLessThan(TAIL);
    });

    test("its distance is fixed when it is made: a page that wakes late cannot fling it", () => {
      const { runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(300);
      const run = runs[0]!;
      const last = run.keyframes.at(-1);
      // Woken a minute late, the strip is where the glide ends, and no further.
      expect(finish(run, 60_000)).toBeCloseTo(placeOf(last), 6);
      expect(run.cancel).toHaveBeenCalled();
    });

    test("ends with its last frame where the drift takes over", () => {
      const { strip, runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(300);
      const run = runs[0]!;
      expect(finish(run)).toBeCloseTo(placeOf(run.keyframes.at(-1)), 6);
      expect(strip).not.toHaveAttribute("data-gliding");
    });

    test("a scroll up runs it back, the drift standing aside, and the drift comes back", () => {
      const { runs } = setup({ at: 200_000 });
      scrollTo(5000);
      onScreen(true);
      scrollTo(4000);
      const run = runs[0]!;
      // Back by the scroll's part, then forward by the drift's return alone.
      const expected = wrap(200_000 - 1000 * SCROLL_SPEED * MS_PER_PX + DRIFT_RETURN_MS / 2);
      expect(Math.abs(finish(run) - expected)).toBeLessThan(TAIL);
    });

    test("going back past the start of a pass, it ends inside one, the same picture", () => {
      const { runs } = setup({ at: 1000 });
      onScreen(true);
      scrollTo(100);
      finish(runs[0]!);
      Object.defineProperty(window, "scrollY", { configurable: true, value: 100 });
      scrollTo(0);
      const at = finish(runs[1]!);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(at).toBeLessThan(DURATION);
    });

    test("another scroll while it glides starts the next from where this one is", () => {
      const { runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(100);
      const first = runs[0]!;
      first.currentTime = 40;
      scrollTo(200);
      expect(first.cancel).toHaveBeenCalled();
      const second = runs[1]!;
      expect(second.startTime).toBe(TIMELINE_NOW);
      // Where the first had got to, 40ms in, and how fast it was going.
      const perPx = (MS_PER_PX * SCROLL_SPEED) / GLIDE_TAU_MS;
      const there = planGlide({ at: 10_000, base: 1, extra: 100 * perPx, drift: 1 }).state(40);
      expect(placeOf(second.keyframes[0])).toBeCloseTo(wrap(there.at), 6);
      // What the first had left to run, and all the second scroll adds.
      const left = there.extra * GLIDE_TAU_MS;
      const expected = wrap(
        there.at + Number(second.options.duration) + left + 100 * SCROLL_SPEED * MS_PER_PX,
      );
      expect(Math.abs(finish(second) - expected)).toBeLessThan(TAIL);
    });

    test("a scroll back that cancels the glide leaves the drift where the strip is", () => {
      const { strip, animation, runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(100);
      scrollTo(0);
      expect(runs).toHaveLength(1);
      expect(runs[0]!.cancel).toHaveBeenCalled();
      expect(animation.currentTime).toBeCloseTo(10_000, 6);
      expect(strip).not.toHaveAttribute("data-gliding");
    });

    test("is 15% under the 2.5 of the cut before", () => {
      expect(SCROLL_SPEED).toBeCloseTo(2.5 * 0.85);
    });

    describe("below lg", () => {
      beforeEach(() => {
        wide = false;
      });

      test("asks the lg breakpoint, as NavShell does", () => {
        setup({ at: 10_000 });
        onScreen(true);
        scrollTo(100);
        expect(queries).toContain("(min-width: 1024px)");
      });

      test("leaves the strip to its drift: no glide, either way (Shivanshu, 2026-12-12)", () => {
        const { runs, animation, strip } = setup({ at: 10_000 });
        onScreen(true);
        scrollTo(600);
        scrollTo(100);
        expect(runs).toHaveLength(0);
        expect(animation.currentTime).toBe(10_000);
        expect(strip).not.toHaveAttribute("data-gliding");
      });

      test("keeps count of the page while it waits, so lg glides only the scroll it sees", () => {
        const { runs } = setup({ at: 10_000 });
        onScreen(true);
        scrollTo(600);
        wide = true;
        scrollTo(700);
        const run = runs[0]!;
        const expected = wrap(
          10_000 + Number(run.options.duration) + 100 * SCROLL_SPEED * MS_PER_PX,
        );
        expect(Math.abs(finish(run) - expected)).toBeLessThan(TAIL);
      });
    });

    test("does nothing until any of the strip is on screen, and nothing once it has left", () => {
      const { runs } = setup({ at: 1000 });
      scrollTo(100);
      expect(runs).toHaveLength(0);
      onScreen(true);
      onScreen(false);
      scrollTo(300);
      expect(runs).toHaveLength(0);
    });

    test("counts from where the page was when the strip came on screen", () => {
      const { runs } = setup({ at: 1000 });
      scrollTo(900);
      onScreen(true);
      scrollTo(910);
      const run = runs[0]!;
      const expected = wrap(1000 + Number(run.options.duration) + 10 * SCROLL_SPEED * MS_PER_PX);
      expect(Math.abs(finish(run) - expected)).toBeLessThan(TAIL);
    });

    test("runs a crawling strip on from its crawl, the drift's part what hover left it", () => {
      const { animation, runs } = setup({ at: 1000 });
      animation.playbackRate = HOVER_RATE;
      onScreen(true);
      scrollTo(50);
      const perPx = (MS_PER_PX * SCROLL_SPEED) / GLIDE_TAU_MS;
      const plan = planGlide({ at: 1000, base: HOVER_RATE, extra: 50 * perPx, drift: HOVER_RATE });
      expect(runs[0]!.options.duration).toBeCloseTo(plan.ms, 6);
      expect(finish(runs[0]!)).toBeCloseTo(wrap(plan.state(plan.ms).at), 6);
    });

    test("runs a strip that focus or the pause button holds, with no drift to add to", () => {
      const { strip, animation, runs } = setup({ at: 1000 });
      animation.playState = "paused";
      onScreen(true);
      scrollTo(50);
      expect(strip).toHaveAttribute("data-gliding");
      // The scroll's part alone, and the drift is still held after it.
      const expected = 1000 + 50 * SCROLL_SPEED * MS_PER_PX;
      expect(Math.abs(finish(runs[0]!) - expected)).toBeLessThan(TAIL);
      expect(animation.playState).toBe("paused");
    });

    test("the pause button pressed mid-glide stops it where it is", () => {
      const { strip, animation, pause, runs } = setup({ at: 1000 });
      onScreen(true);
      scrollTo(100);
      const run = runs[0]!;
      run.currentTime = 30;
      fireEvent.click(pause);
      expect(run.cancel).toHaveBeenCalled();
      const perPx = (MS_PER_PX * SCROLL_SPEED) / GLIDE_TAU_MS;
      const there = planGlide({ at: 1000, base: 1, extra: 100 * perPx, drift: 1 }).state(30).at;
      expect(animation.currentTime).toBeCloseTo(there, 6);
      expect(strip).not.toHaveAttribute("data-gliding");
    });

    test("leaves the strip alone while keyboard focus is in it", () => {
      const { runs, link } = setup({ at: 1000 });
      link.focus();
      onScreen(true);
      scrollTo(100);
      expect(runs).toHaveLength(0);
    });

    test("a card taking focus ends a glide at once", () => {
      const { strip, runs, link } = setup({ at: 1000 });
      onScreen(true);
      scrollTo(100);
      act(() => link.focus());
      expect(runs[0]!.cancel).toHaveBeenCalled();
      expect(strip).not.toHaveAttribute("data-gliding");
    });

    test("a press ends a glide at once, and a drag is not disturbed by the scroll", () => {
      const { strip, runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(100);
      fireEvent.pointerDown(strip, { button: 0, clientX: 500, pointerId: 1 });
      expect(runs[0]!.cancel).toHaveBeenCalled();
      expect(strip).not.toHaveAttribute("data-gliding");
      fireEvent.pointerMove(window, { clientX: 400, pointerId: 1 });
      scrollTo(300);
      expect(runs).toHaveLength(1);
      fireEvent.pointerUp(window, { pointerId: 1 });
    });

    test("a sideways trackpad swipe ends a glide before it moves the strip", () => {
      const { strip, runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(100);
      fireEvent.wheel(strip, { deltaX: 40, deltaY: 0 });
      expect(runs[0]!.cancel).toHaveBeenCalled();
      expect(strip).not.toHaveAttribute("data-gliding");
    });

    test("waits while the opening's entrance runs, which a glide would replace", () => {
      const { animation, runs } = setup({ at: 1000 });
      const arrive = { playState: "running" };
      screen.getByTestId("track").getAnimations = () =>
        [animation, arrive] as unknown as Animation[];
      onScreen(true);
      scrollTo(100);
      expect(runs).toHaveLength(0);
      arrive.playState = "finished";
      scrollTo(200);
      expect(runs).toHaveLength(1);
    });

    test("does not take its own glide for the opening's entrance", () => {
      // In a browser the running glide is one of the track's animations too.
      const { animation, runs } = setup({ at: 10_000 });
      screen.getByTestId("track").getAnimations = () =>
        [
          animation,
          ...runs.map((run) => Object.assign(run, { playState: "running" })),
        ] as unknown as Animation[];
      onScreen(true);
      scrollTo(100);
      scrollTo(200);
      expect(runs).toHaveLength(2);
      expect(runs[0]!.cancel).toHaveBeenCalled();
    });

    test("starts a glide from the pass's start on a drift that has no time yet", () => {
      const { animation, runs } = setup();
      Object.assign(animation, { currentTime: null });
      onScreen(true);
      scrollTo(100);
      expect(placeOf(runs[0]!.keyframes[0])).toBeCloseTo(0, 6);
    });

    test("a glide stopped before it has a time leaves the strip where it began", () => {
      const { animation, pause, runs } = setup({ at: 1000 });
      onScreen(true);
      scrollTo(100);
      Object.assign(runs[0]!, { currentTime: null });
      fireEvent.click(pause);
      expect(animation.currentTime).toBeCloseTo(1000, 6);
    });

    test("another scroll before the glide has a time starts the next from where it began", () => {
      const { runs } = setup({ at: 10_000 });
      onScreen(true);
      scrollTo(100);
      Object.assign(runs[0]!, { currentTime: null });
      scrollTo(200);
      expect(placeOf(runs[1]!.keyframes[0])).toBeCloseTo(10_000, 6);
    });

    test("leaves the strip alone under reduced motion, where it does not drift", () => {
      const { strip, runs } = setup({ animated: false });
      strip.scrollLeft = 50;
      onScreen(true);
      scrollTo(100);
      expect(strip.scrollLeft).toBe(50);
      expect(runs).toHaveLength(0);
      expect(strip).not.toHaveAttribute("data-gliding");
    });

    test("does nothing on a strip that has no track yet", () => {
      render(
        <section data-hero>
          <StripControls />
          <div data-hero-strip />
        </section>,
      );
      onScreen(true);
      expect(() => scrollTo(100)).not.toThrow();
    });

    test("stops listening, observing and gliding on unmount", () => {
      const { runs, unmount } = setup({ at: 1000 });
      onScreen(true);
      scrollTo(100);
      const before = observersDisconnected;
      unmount();
      expect(observersDisconnected).toBe(before + 1);
      expect(runs[0]!.cancel).toHaveBeenCalled();
      scrollTo(300);
      expect(runs).toHaveLength(1);
    });
  });

  describe("the opening", () => {
    afterEach(() => document.documentElement.removeAttribute("data-intro"));

    /** An animationend on `target`, named as CSS Modules hashes it. */
    const ended = (target: Element, name: string) => {
      const event = new Event("animationend", { bubbles: true });
      Object.defineProperty(event, "animationName", { value: `HomeHero-module__x__${name}` });
      fireEvent(target, event);
    };

    test("leaves data-intro on <html> while the opening plays", () => {
      document.documentElement.setAttribute("data-intro", "");
      setup();
      expect(document.documentElement.hasAttribute("data-intro")).toBe(true);
    });

    const row = () => screen.getByRole("button", { name: "Pause the images" }).parentElement!;

    test("takes it off once the pause row has faded in, the opening's last step", () => {
      document.documentElement.setAttribute("data-intro", "");
      setup();
      ended(row(), "hero-in");
      expect(document.documentElement.hasAttribute("data-intro")).toBe(false);
    });

    test("not when the strip lands, which is sooner, or when anything else ends", () => {
      document.documentElement.setAttribute("data-intro", "");
      const { strip, link } = setup();
      ended(strip, "hero-arrive");
      ended(strip, "hero-in");
      ended(link, "hero-in");
      ended(row(), "hero-arrive");
      expect(document.documentElement.hasAttribute("data-intro")).toBe(true);
    });

    test("survives development's mount, unmount and mount again", () => {
      document.documentElement.setAttribute("data-intro", "");
      render(
        <StrictMode>
          <section data-hero>
            <StripControls />
            <div data-hero-strip />
          </section>
        </StrictMode>,
      );
      expect(document.documentElement.hasAttribute("data-intro")).toBe(true);
    });

    test("stops listening on unmount", () => {
      document.documentElement.setAttribute("data-intro", "");
      const { unmount } = setup();
      const button = row();
      unmount();
      expect(document.documentElement.hasAttribute("data-intro")).toBe(true);
      ended(button, "hero-in");
      expect(document.documentElement.hasAttribute("data-intro")).toBe(true);
    });
  });
});

describe("StripControls: a drag let go carries on (Shivanshu, 2026-12-16)", () => {
  /** A pointer event at a given moment, which fireEvent cannot set. */
  const at = (type: string, t: number, clientX: number) => {
    const event = new FakePointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientX });
    Object.defineProperty(event, "timeStamp", { value: t });
    return event;
  };
  /** A press at the first [x, t], moved through the rest, let go at `up`. */
  const flick = (target: Element, moves: [number, number][], up: [number, number], end = "up") => {
    const [[x0, t0] = [0, 0], ...rest] = moves;
    fireEvent(target, at("pointerdown", t0, x0));
    for (const [x, t] of rest) fireEvent(target, at("pointermove", t, x));
    fireEvent(target, at(end === "up" ? "pointerup" : "pointercancel", up[1], up[0]));
  };
  const wrap = (place: number) => ((place % DURATION) + DURATION) % DURATION;
  const finish = (run: FakeRun) => {
    run.currentTime = Number(run.options.duration);
    act(() => run.onfinish?.());
    return Number(run.drift.currentTime);
  };
  const TAIL = GLIDE_END * GLIDE_TAU_MS + 1;
  // 500 to 400 in 100ms; the last FLING_WINDOW_MS before the release, from
  // 450 at 50ms, is a pixel a ms to the left.
  const LEFT: [number, number][] = [
    [500, 0],
    [490, 10],
    [450, 50],
    [400, 90],
  ];

  it("runs on at the hand's speed and eases off: GLIDE_TAU_MS of it in all", () => {
    const { strip, animation, runs } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 100]);
    expect(animation.currentTime).toBeCloseTo(10_000 + 100 * MS_PER_PX);
    expect(runs).toHaveLength(1);
    expect(strip).toHaveAttribute("data-gliding");
    expect(runs[0]!.startTime).toBe(TIMELINE_NOW);
    const run = runs[0]!;
    const expected = wrap(14_000 + Number(run.options.duration) + GLIDE_TAU_MS * MS_PER_PX);
    expect(Math.abs(finish(run) - expected)).toBeLessThan(TAIL);
    expect(strip).not.toHaveAttribute("data-gliding");
  });

  it("measures only the last FLING_WINDOW_MS of the hand", () => {
    expect(FLING_WINDOW_MS).toBe(80);
    const { strip, runs } = setup({ at: 10_000 });
    // Fast early, slow late: the slow end is what carries on.
    flick(
      strip,
      [
        [800, 0],
        [500, 20],
        [480, 100],
        [470, 140],
      ],
      [460, 180],
    );
    const plan = planGlide({
      at: wrap(10_000 + 330 * MS_PER_PX),
      base: 1,
      extra: (20 / 80) * MS_PER_PX,
      drift: 1,
    });
    expect(runs[0]!.options.duration).toBeCloseTo(plan.ms, 6);
  });

  it("a flick right runs it back, the drift standing aside and coming back", () => {
    const { strip, runs } = setup({ at: 200_000 });
    flick(
      strip,
      [
        [400, 0],
        [450, 50],
        [500, 90],
      ],
      [500, 100],
    );
    const start = 200_000 - 100 * MS_PER_PX;
    const expected = wrap(start - GLIDE_TAU_MS * MS_PER_PX + DRIFT_RETURN_MS / 2);
    expect(Math.abs(finish(runs[0]!) - expected)).toBeLessThan(TAIL);
  });

  it("works below lg too, where a finger is the hand", () => {
    wide = false;
    const { strip, runs } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 100]);
    expect(runs).toHaveLength(1);
  });

  it("leaves the strip where it is when the hand stopped before it let go", () => {
    const { strip, animation, runs } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 90 + FLING_WINDOW_MS + 1]);
    expect(runs).toHaveLength(0);
    expect(animation.currentTime).toBeCloseTo(14_000);
  });

  it("nor when it lets go in the same moment as its last move", () => {
    const { strip, runs } = setup({ at: 10_000 });
    flick(
      strip,
      [
        [500, 0],
        [400, 90],
      ],
      [400, 90],
    );
    expect(runs).toHaveLength(0);
  });

  it("nor when the browser takes the gesture", () => {
    const { strip, runs } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 100], "cancel");
    expect(runs).toHaveLength(0);
  });

  it("nor for a plain press, which was never a drag", () => {
    const { strip, runs } = setup({ at: 10_000 });
    flick(strip, [[500, 0]], [500, 40]);
    expect(runs).toHaveLength(0);
  });

  it("a flick that ends on a card's link still does not open it", () => {
    const { strip, link, runs } = setup({ at: 10_000 });
    flick(link, LEFT, [400, 100]);
    expect(runs).toHaveLength(1);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(strip).toHaveAttribute("data-gliding");
  });

  it("a press catches it where it has got to", () => {
    const { strip, animation, runs } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 100]);
    const run = runs[0]!;
    run.currentTime = 30;
    fireEvent(strip, at("pointerdown", 200, 300));
    expect(run.cancel).toHaveBeenCalled();
    const there = planGlide({ at: 14_000, base: 1, extra: MS_PER_PX, drift: 1 }).state(30).at;
    expect(animation.currentTime).toBeCloseTo(wrap(there), 6);
    expect(strip).not.toHaveAttribute("data-gliding");
  });

  it("does nothing under reduced motion, where the strip is a plain scroller", () => {
    const { strip, runs } = setup({ animated: false });
    strip.scrollLeft = 200;
    flick(strip, LEFT, [400, 100]);
    expect(strip.scrollLeft).toBe(300);
    expect(runs).toHaveLength(0);
    expect(strip).not.toHaveAttribute("data-gliding");
  });

  it("waits while the opening's entrance runs, which a glide would replace", () => {
    const { strip, animation, runs } = setup({ at: 10_000 });
    screen.getByTestId("track").getAnimations = () =>
      [animation, { playState: "running" }] as unknown as Animation[];
    flick(strip, LEFT, [400, 100]);
    expect(runs).toHaveLength(0);
  });
});
