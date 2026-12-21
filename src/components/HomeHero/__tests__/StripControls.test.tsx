import { StrictMode } from "react";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { DRIFT_RETURN_MS, GLIDE_END, GLIDE_TAU_MS, planGlide } from "../glide";
import {
  DRAG_MIN_PX,
  FLING_WINDOW_MS,
  HOVER_EASE_MS,
  HOVER_RATE,
  LABEL_EASE_MS,
  REVEAL_GUTTER_PX,
  StripControls,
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
// pointerId.
class FakePointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "";
  }
}

// Nor Element.animate or document.timeline: a fling's glide is recorded as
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

beforeAll(() => {
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: FakePointerEvent });
  Object.defineProperty(document, "timeline", {
    configurable: true,
    value: { currentTime: TIMELINE_NOW },
  });
});

// jsdom has no hit test either: by default nothing is under the pointer.
beforeEach(() => {
  document.elementFromPoint = () => null;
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

  // Shivanshu, 2026-12-21: one label for the whole strip, in place of a tag to
  // each card, which closed at one card's edge and opened again on the next.
  // The words two labels share at their start stay where they are against the
  // pointer; the rest rolls over, and the label grows and shrinks at its end.
  describe("the one label in the pointer's place", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
      jest.useRealTimers();
      document.documentElement.removeAttribute("dir");
    });

    const SCREEN = { clientWidth: 1440, clientHeight: 900 };
    const GAP = 8;
    const HEIGHT = 30;
    const CARDS = [
      { words: "View curtains", width: 120 },
      { words: "View cameras", width: 112 },
      { words: "View air conditioning", width: 170 },
    ];
    // Half the narrowest label's width, whatever it says.
    const LEAD = 56;
    /** Where the label is with the pointer here: its start, and its top. */
    const placed = (x: number, y = 200) => `${x - LEAD}px ${y - HEIGHT / 2}px`;

    /**
     * Three cards, 400 wide and 300 tall, GAP apart, the first at (100, 50),
     * in a strip as wide as the screen. The hit test is by those places, so
     * `carry` moves the cards under a still pointer as the drift would.
     */
    function labelled({
      cards: own = CARDS,
      ...options
    }: Parameters<typeof setup>[0] & { cards?: typeof CARDS } = {}) {
      for (const [side, value] of Object.entries(SCREEN))
        Object.defineProperty(document.documentElement, side, { configurable: true, value });
      const view = setup(options);
      const list = view.strip.querySelector("ul")!;
      let left = 100;
      const measured = jest.fn();
      const cards = own.map(({ words, width }, index) => {
        const card = document.createElement("li");
        card.innerHTML = `<a href="#${index}"><span data-tag>${words}</span></a>`;
        const box = () => ({ left: left + index * (400 + GAP), top: 50, width: 400, height: 300 });
        card.getBoundingClientRect = () => ({ ...box(), right: box().left + 400 }) as DOMRect;
        card.querySelector("span")!.getBoundingClientRect = () => {
          measured(words);
          return { width, height: HEIGHT } as DOMRect;
        };
        return card;
      });
      list.replaceChildren(...cards);
      document.elementFromPoint = (x, y) => {
        if (y < 50 || y > 350) return document.body;
        const card = cards.find((li) => {
          const box = li.getBoundingClientRect();
          return x >= box.left && x < box.right;
        });
        return card?.querySelector("a") ?? card ?? list;
      };
      const label = document.querySelector<HTMLElement>("[data-strip-label]")!;
      const [kept, flip] = Array.from(label.children) as [HTMLElement, HTMLElement];
      return {
        ...view,
        cards,
        label,
        kept,
        measured,
        /** The two slots after the words that stay, the one now said marked. */
        slots: () =>
          Array.from(flip.children, (el) => [el.textContent, el.hasAttribute("data-now")]),
        said: () => `${kept.textContent}${flip.querySelector("[data-now]")!.textContent}`,
        open: () => label.hasAttribute("data-on"),
        at: () => label.style.translate,
        width: () => parseFloat(label.style.inlineSize),
        carry: (dx: number) => (left += dx),
        hover: (x: number, y = 200, pointerType = "mouse") =>
          fireEvent.pointerMove(view.strip, { pointerType, clientX: x, clientY: y }),
        run: (ms: number) => act(() => jest.advanceTimersByTime(ms)),
      };
    }

    it("tells the stylesheet a label is here, so the cards' own tags stay down", () => {
      expect(labelled().strip).toHaveAttribute("data-hand");
    });

    it("is shut and empty until a mouse comes, and hidden from a screen reader", () => {
      const { label, open } = labelled();
      expect(open()).toBe(false);
      expect(label).toHaveTextContent("");
      expect(label).toHaveAttribute("aria-hidden", "true");
    });

    it("opens on the pointer, with the words of the card under it, at their width", () => {
      const { hover, open, said, at, width } = labelled();
      hover(300);
      expect(open()).toBe(true);
      expect(said()).toBe("View curtains");
      expect(at()).toBe(placed(300));
      expect(width()).toBe(120);
    });

    it("stays on the pointer to the card's very edges, not a step inside them", () => {
      const { hover, at } = labelled();
      for (const [x, y] of [
        [100, 200],
        [499, 200],
        [300, 50],
        [300, 350],
      ] as const) {
        hover(x, y);
        expect(at()).toBe(placed(x, y));
      }
    });

    it("never shuts between two cards: edge, gap, edge, a pixel at a time", () => {
      const { hover, run, open, said, at } = labelled();
      const heard: string[] = [];
      for (let x = 480; x <= 530; x += 1) {
        hover(x);
        expect(open()).toBe(true);
        expect(at()).toBe(placed(x));
        run(16);
        expect(open()).toBe(true);
        if (heard.at(-1) !== said()) heard.push(said());
      }
      expect(heard).toEqual(["View curtains", "View cameras"]);
    });

    it("keeps the last card's words over a gap", () => {
      const { hover, said } = labelled();
      hover(499);
      hover(504);
      expect(said()).toBe("View curtains");
      hover(912);
      expect(said()).toBe("View curtains");
    });

    it("entered by a gap, says the card's after it", () => {
      const { hover, open, said } = labelled();
      hover(504);
      expect(open()).toBe(true);
      expect(said()).toBe("View cameras");
    });

    it("stays shut on a strip whose cards have not come", () => {
      const { strip, open, hover } = labelled();
      strip.querySelector("ul")!.replaceChildren();
      hover(504);
      expect(open()).toBe(false);
    });

    it("takes the next card's words as the drift carries it under a still pointer", () => {
      const { hover, run, carry, open, said, at } = labelled();
      hover(490);
      expect(said()).toBe("View curtains");
      carry(-14);
      run(16);
      // The gap is under it now.
      expect([open(), said()]).toEqual([true, "View curtains"]);
      carry(-14);
      run(16);
      expect([open(), said()]).toEqual([true, "View cameras"]);
      expect(at()).toBe(placed(490));
    });

    it("takes the words of the card a swipe brings under a still pointer", () => {
      const { strip, hover, carry, said, at } = labelled();
      hover(300);
      carry(-408);
      fireEvent.wheel(strip, { deltaX: 408, deltaY: 0, clientX: 300, clientY: 200 });
      expect(said()).toBe("View cameras");
      expect(at()).toBe(placed(300));
    });

    // A wheel's place comes in whole pixels: taken from it, the label twitched
    // by the pointer's fraction at every swipe (found 2026-12-21).
    it("does not move for a swipe, whose place is rounded", () => {
      const { strip, hover, at } = labelled();
      hover(300.75, 200.5);
      const before = at();
      expect(before).toBe(placed(300.75, 200.5));
      fireEvent.wheel(strip, { deltaX: 20, deltaY: 0, clientX: 300, clientY: 200 });
      expect(at()).toBe(before);
    });

    it("opens on a swipe that comes before the mouse has moved at all", () => {
      const { strip, open, at } = labelled();
      fireEvent.wheel(strip, { deltaX: 20, deltaY: 0, clientX: 300, clientY: 200 });
      expect(open()).toBe(true);
      expect(at()).toBe(placed(300));
    });

    it("follows the hand that drags the strip, and says the card it lets go on", () => {
      const { strip, said, at } = labelled();
      drag(strip, [300, 400, 600], { pointerType: "mouse", clientY: 200 });
      expect(said()).toBe("View cameras");
      expect(at()).toBe(placed(600));
    });

    it("stays with a hand that drags off the strip, and shuts once it lets go there", () => {
      const { strip, run, open, said, at } = labelled();
      const to = (type: "pointerDown" | "pointerMove" | "pointerUp", x: number, y: number) =>
        fireEvent[type](strip, {
          pointerId: 1,
          pointerType: "mouse",
          button: 0,
          clientX: x,
          clientY: y,
        });
      to("pointerDown", 300, 200);
      to("pointerMove", 320, 200);
      to("pointerMove", 340, 20);
      expect([open(), said(), at()]).toEqual([true, "View curtains", placed(340, 20)]);
      to("pointerUp", 340, 20);
      run(16);
      expect(open()).toBe(false);
    });

    describe("the words that stay and the name that rolls over", () => {
      it("keeps the shared word's own text, untouched through every change", () => {
        const { hover, run, kept } = labelled();
        hover(300);
        const view = kept.firstChild;
        expect(view!.nodeValue).toBe("View ");
        for (const x of [700, 1100, 700, 300, 1100]) {
          hover(x);
          run(48);
          expect(kept.firstChild).toBe(view);
        }
        expect(kept).not.toHaveAttribute("style");
      });

      it("puts the new name in the slot the last but one left, so one goes as one comes", () => {
        const { hover, slots } = labelled();
        hover(300);
        // Nothing to roll over as it opens.
        expect(slots()).toEqual([
          ["curtains", true],
          ["", false],
        ]);
        hover(700);
        expect(slots()).toEqual([
          ["curtains", false],
          ["cameras", true],
        ]);
        hover(1100);
        expect(slots()).toEqual([
          ["air conditioning", true],
          ["cameras", false],
        ]);
      });

      const pair = (...words: [string, string]) =>
        words.map((it, index) => ({ words: it, width: 120 + index }));

      it("keeps as many whole words as the two share", () => {
        const { hover, kept, slots } = labelled({
          cards: pair("View garage doors", "View garage lights"),
        });
        hover(300);
        hover(700);
        expect(kept.textContent).toBe("View garage ");
        expect(slots()).toEqual([
          ["doors", false],
          ["lights", true],
        ]);
      });

      it("and only whole ones: the start of a word does not stay", () => {
        const { hover, kept, slots } = labelled({ cards: pair("View cameras", "View carports") });
        hover(300);
        hover(700);
        expect(kept.textContent).toBe("View ");
        expect(slots()).toEqual([
          ["cameras", false],
          ["carports", true],
        ]);
      });

      it("rolls two labels that share nothing over whole", () => {
        const { hover, kept, slots, said } = labelled({
          cards: pair("View curtains", "See audio"),
        });
        hover(300);
        hover(700);
        expect(kept.textContent).toBe("");
        expect(slots()).toEqual([
          ["View curtains", false],
          ["See audio", true],
        ]);
        // And back: nothing shared this way either.
        hover(300);
        expect(said()).toBe("View curtains");
        expect(kept.textContent).toBe("");
      });

      it("takes a label that is the start of the last, and the other way about", () => {
        const { hover, kept, slots } = labelled({ cards: pair("View audio", "View") });
        hover(300);
        hover(700);
        expect(kept.textContent).toBe("View ");
        expect(slots()).toEqual([
          ["audio", false],
          ["", true],
        ]);
        hover(300);
        expect(slots()).toEqual([
          ["audio", true],
          ["", false],
        ]);
      });

      it("rolls nothing over between two cards that say the same", () => {
        const { hover, label } = labelled({ cards: pair("View audio", "View audio") });
        hover(300);
        const before = label.innerHTML;
        hover(700);
        expect(label.innerHTML).toBe(before);
      });

      it("rolls nothing over as it opens again on another card", () => {
        const { strip, hover, slots, said } = labelled();
        hover(300);
        fireEvent.pointerLeave(strip);
        hover(1100);
        expect(said()).toBe("View air conditioning");
        expect(slots()[0]).toEqual(["air conditioning", true]);
      });

      it("does the same in Arabic, by whole words too", () => {
        const { hover, kept, slots } = labelled({
          cards: pair("عرض الإضاءة", "عرض الأقفال الذكية"),
        });
        hover(300);
        hover(700);
        expect(kept.textContent).toBe("عرض ");
        expect(slots()).toEqual([
          ["الإضاءة", false],
          ["الأقفال الذكية", true],
        ]);
      });
    });

    it("says nothing new while the pointer moves about one card", () => {
      const { hover, run, label, measured } = labelled();
      hover(300);
      const first = label.innerHTML;
      const reads = measured.mock.calls.length;
      for (const x of [310, 320, 330]) {
        hover(x);
        run(16);
      }
      expect(label.innerHTML).toBe(first);
      expect(measured).toHaveBeenCalledTimes(reads);
    });

    it("eases its width to the new words with its start standing still", () => {
      const { hover, run, width, at } = labelled();
      hover(700);
      run(16);
      expect(width()).toBe(112);
      hover(1100);
      expect(width()).toBe(112);
      const seen: number[] = [];
      for (let frame = 0; frame < 60; frame += 1) {
        run(16);
        seen.push(width());
        expect(at()).toBe(placed(1100));
      }
      expect(seen[0]).toBeGreaterThan(112);
      expect(seen[0]).toBeLessThan(140);
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      expect(seen.at(-1)).toBe(170);
      // Most of the way in a few of its time constants.
      expect(seen[Math.ceil((LABEL_EASE_MS * 3) / 16)]).toBeGreaterThan(164);
    });

    it("eases down to shorter words as it does up to longer ones", () => {
      const { hover, run, width } = labelled();
      hover(1100);
      hover(700);
      run(32);
      expect(width()).toBeLessThan(170);
      expect(width()).toBeGreaterThan(112);
      run(LABEL_EASE_MS * 8);
      expect(width()).toBe(112);
    });

    it("starts half the narrowest label before the pointer, so the pointer is in every one", () => {
      const { hover, run, at, width } = labelled();
      for (const x of [300, 700, 1100]) {
        hover(x);
        run(LABEL_EASE_MS * 8);
        const start = parseFloat(at());
        expect(x - start).toBe(LEAD);
        expect(start + width()).toBeGreaterThan(x);
      }
    });

    it("measures the words as they change, never in a frame between", () => {
      const { hover, run, measured } = labelled();
      hover(300);
      measured.mockClear();
      hover(700);
      run(1000);
      expect(measured.mock.calls).toEqual([["View cameras"]]);
    });

    it("opens again at its words' own width, with nothing to ease from", () => {
      const { strip, hover, width } = labelled();
      hover(1100);
      fireEvent.pointerLeave(strip);
      hover(700);
      expect(width()).toBe(112);
    });

    it("under reduced motion, where no strip drifts, takes the width at once", () => {
      const { hover, run, width, said, at } = labelled({ animated: false });
      hover(700);
      run(16);
      hover(1100);
      run(16);
      expect(said()).toBe("View air conditioning");
      expect(width()).toBe(170);
      expect(at()).toBe(placed(1100));
    });

    it("is held whole on the screen at the screen's own edges, and there alone", () => {
      const { hover, carry, run, at } = labelled();
      carry(-100);
      hover(3);
      expect(at()).toBe("0px 185px");
      hover(LEAD);
      expect(at()).toBe("0px 185px");
      hover(LEAD + 1);
      expect(at()).toBe("1px 185px");
      carry(300);
      hover(1438);
      // By the width it has got to, so it is whole on the way to 170 as well.
      expect(at()).toBe(`${SCREEN.clientWidth - 120}px 185px`);
      run(LABEL_EASE_MS * 8);
      expect(at()).toBe(`${SCREEN.clientWidth - 170}px 185px`);
    });

    it("and at the screen's foot and head, where the strip runs on past it", () => {
      const { hover, at } = labelled();
      Object.defineProperty(document.documentElement, "clientHeight", {
        configurable: true,
        value: 210,
      });
      hover(300, 205);
      expect(at()).toBe(`${300 - LEAD}px 180px`);
      document.elementFromPoint = () => document.querySelector("li");
      hover(300, 4);
      expect(at()).toBe(`${300 - LEAD}px 0px`);
    });

    // The start is on the right there: the label hangs from the screen's
    // right edge and is moved back from it, so it grows to the left.
    describe("right to left", () => {
      beforeEach(() => document.documentElement.setAttribute("dir", "rtl"));

      it("starts the same lead before the pointer, counted from the right", () => {
        const { hover, run, at, width } = labelled();
        const from = (x: number) => `${-(SCREEN.clientWidth - x - LEAD)}px 185px`;
        hover(700);
        expect(at()).toBe(from(700));
        hover(1100);
        run(48);
        expect(at()).toBe(from(1100));
        expect(width()).toBeGreaterThan(112);
        run(LABEL_EASE_MS * 8);
        expect(at()).toBe(from(1100));
      });

      it("is held whole at both edges", () => {
        const { hover, carry, run, at } = labelled();
        carry(-100);
        hover(2);
        run(LABEL_EASE_MS * 8);
        expect(at()).toBe(`${-(SCREEN.clientWidth - 120)}px 185px`);
        carry(300);
        hover(1438);
        expect(parseFloat(at())).toBeCloseTo(0);
      });
    });

    it("shuts as the pointer leaves the strip, where the pointer had it and still saying it", () => {
      const { strip, hover, run, open, said, at } = labelled();
      hover(300);
      fireEvent.pointerLeave(strip);
      expect(open()).toBe(false);
      run(HOVER_EASE_MS * 10);
      expect(at()).toBe(placed(300));
      expect(said()).toBe("View curtains");
      expect(jest.getTimerCount()).toBe(0);
    });

    it("shuts under what covers the strip, as the nav and the cookie banner do", () => {
      const { hover, run, open } = labelled();
      hover(300);
      document.elementFromPoint = () => document.body;
      run(16);
      expect(open()).toBe(false);
    });

    it("does nothing for a finger, which has each card's own tag", () => {
      const { hover, open, at } = labelled();
      hover(300, 200, "touch");
      expect(open()).toBe(false);
      expect(at()).toBe("");
    });

    it("shuts over a card with no link, which leads nowhere, and opens again after it", () => {
      const { cards, hover, open, said } = labelled();
      cards[1]!.replaceChildren();
      hover(300);
      hover(700);
      expect(open()).toBe(false);
      hover(1100);
      expect(open()).toBe(true);
      expect(said()).toBe("View air conditioning");
    });

    it("goes with the hero, frames and all", () => {
      const { strip, hover, unmount } = labelled();
      hover(300);
      unmount();
      expect(document.querySelector("[data-strip-label]")).toBeNull();
      expect(strip).not.toHaveAttribute("data-hand");
      expect(jest.getTimerCount()).toBe(0);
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

    // On a slow phone the script can come after the opening is over: its end is
    // never heard, and the nav, held at its own end, would never hide.
    test("takes it off at once if that row had already faded in before the script ran", () => {
      // The track answers for itself, so this is the row's.
      const animations = jest.spyOn(Element.prototype, "getAnimations");
      const played = (playState: AnimationPlayState) =>
        animations.mockReturnValue([{ playState } as Animation]);
      document.documentElement.setAttribute("data-intro", "");
      played("running");
      const { unmount } = setup();
      expect(document.documentElement.hasAttribute("data-intro")).toBe(true);
      unmount();
      played("finished");
      setup();
      expect(document.documentElement.hasAttribute("data-intro")).toBe(false);
      animations.mockRestore();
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

  it("under a mouse, carries on from the drift's crawl, the part hover left it", () => {
    const { strip, animation, runs } = setup({ at: 10_000 });
    animation.playbackRate = HOVER_RATE;
    flick(strip, LEFT, [400, 100]);
    const plan = planGlide({ at: 14_000, base: HOVER_RATE, extra: MS_PER_PX, drift: HOVER_RATE });
    expect(runs[0]!.options.duration).toBeCloseTo(plan.ms, 6);
    expect(finish(runs[0]!)).toBeCloseTo(wrap(plan.state(plan.ms).at), 6);
  });

  it("runs a strip the pause button holds by the hand's part alone, and leaves it held", () => {
    const { strip, animation, runs } = setup({ at: 10_000 });
    animation.playState = "paused";
    flick(strip, LEFT, [400, 100]);
    expect(strip).toHaveAttribute("data-gliding");
    const expected = 14_000 + GLIDE_TAU_MS * MS_PER_PX;
    expect(Math.abs(finish(runs[0]!) - expected)).toBeLessThan(TAIL);
    expect(animation.playState).toBe("paused");
  });

  it("the pause button pressed mid-glide stops it where it is", () => {
    const { strip, animation, pause, runs } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 100]);
    const run = runs[0]!;
    run.currentTime = 30;
    fireEvent.click(pause);
    expect(run.cancel).toHaveBeenCalled();
    const there = planGlide({ at: 14_000, base: 1, extra: MS_PER_PX, drift: 1 }).state(30).at;
    expect(animation.currentTime).toBeCloseTo(wrap(there), 6);
    expect(strip).not.toHaveAttribute("data-gliding");
  });

  it("stopped before it has a time, leaves the strip where the hand let it go", () => {
    const { strip, animation, pause, runs } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 100]);
    Object.assign(runs[0]!, { currentTime: null });
    fireEvent.click(pause);
    expect(animation.currentTime).toBeCloseTo(14_000, 6);
  });

  it.each([
    ["a card taking focus", (link: HTMLElement) => act(() => link.focus())],
    [
      "a sideways trackpad swipe",
      (link: HTMLElement) => fireEvent.wheel(link, { deltaX: 40, deltaY: 0 }),
    ],
  ])("%s ends it at once", (_, end) => {
    const { strip, link, runs } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 100]);
    end(link);
    expect(runs[0]!.cancel).toHaveBeenCalled();
    expect(strip).not.toHaveAttribute("data-gliding");
  });

  it("leaves the drift be for a hand too slow to glide", () => {
    const { strip, runs } = setup({ at: 10_000 });
    // 0.3px in the last 80ms: under GLIDE_END of the drift's own speed.
    flick(
      strip,
      [
        [500, 0],
        [490, 10],
        [489.7, 85],
      ],
      [489.7, 90],
    );
    expect(runs).toHaveLength(0);
    expect(strip).not.toHaveAttribute("data-gliding");
  });

  it("does nothing on a strip that has no track yet", () => {
    const strip = bare();
    expect(() => flick(strip, LEFT, [400, 100])).not.toThrow();
  });

  it("goes with the hero", () => {
    const { strip, runs, unmount } = setup({ at: 10_000 });
    flick(strip, LEFT, [400, 100]);
    unmount();
    expect(runs[0]!.cancel).toHaveBeenCalled();
  });
});

/**
 * The page's scroll leaves the strip alone (Shivanshu, 2026-12-21): from lg
 * it glided the strip until then. It drifts at its own pace whatever the
 * page does; e2e/home-hero.spec.ts holds it in a browser.
 */
it("StripControls: the page's scroll leaves the strip alone", () => {
  const { strip, animation, runs } = setup({ at: 10_000 });
  Object.defineProperty(window, "scrollY", { configurable: true, value: 600 });
  fireEvent.scroll(window);
  expect(runs).toHaveLength(0);
  expect(animation.currentTime).toBe(10_000);
  expect(strip).not.toHaveAttribute("data-gliding");
});
