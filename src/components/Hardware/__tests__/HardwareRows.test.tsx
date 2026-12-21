import { act, fireEvent, render, screen } from "@testing-library/react";

import { HardwareRows, IN_VIEW, NEAR_MARGIN } from "../HardwareRows";

/**
 * What the island adds to the native rows: the turns and their pause, the way
 * the pictures slide, the open one staying open, the pressed one staying where
 * it is on the screen, and the shut ones' pictures loading as the section
 * nears. One row shutting another is the browser's, by `name`, which jsdom
 * does not run: each row here is shut by hand where a test needs it, and
 * e2e/hardware.spec.ts watches real browsers do it.
 */

class FakeIntersection {
  static all: FakeIntersection[] = [];
  targets: Element[] = [];
  disconnected = false;
  constructor(
    public callback: (entries: Pick<IntersectionObserverEntry, "isIntersecting">[]) => void,
    public options: IntersectionObserverInit,
  ) {
    FakeIntersection.all.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  disconnect() {
    this.disconnected = true;
  }
}

/** The media queries the island asks, each answered as a test sets it. */
const media = {
  still: false,
  beside: false,
  heard: [] as ((event: { matches: boolean }) => void)[],
  dropped: 0,
};

const original = { io: window.IntersectionObserver, mm: window.matchMedia };
const scrollBy = jest.fn();

beforeEach(() => {
  FakeIntersection.all = [];
  window.IntersectionObserver = FakeIntersection as unknown as typeof IntersectionObserver;
  Object.assign(media, { still: false, beside: false, heard: [], dropped: 0 });
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes("reduced-motion") ? media.still : media.beside;
    },
    media: query,
    addEventListener: (_: string, listener: (event: { matches: boolean }) => void) =>
      media.heard.push(listener),
    removeEventListener: () => (media.dropped += 1),
  })) as unknown as typeof window.matchMedia;
  window.scrollBy = scrollBy;
  scrollBy.mockClear();
});

afterEach(() => {
  window.IntersectionObserver = original.io;
  window.matchMedia = original.mm;
});

function setup() {
  const view = render(
    <HardwareRows>
      <details data-testid="one" open>
        <summary>
          <h3>One</h3>
        </summary>
        <p>First words</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="First" loading="lazy" />
      </details>
      <details data-testid="two">
        <summary>
          <h3>Two</h3>
        </summary>
        <p>Second words</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="Second" loading="lazy" />
      </details>
      <p>Not a row</p>
    </HardwareRows>,
  );
  return {
    ...view,
    list: view.container.firstElementChild as HTMLElement,
    one: screen.getByTestId("one") as HTMLDetailsElement,
    two: screen.getByTestId("two") as HTMLDetailsElement,
  };
}

const pause = () => screen.getByRole("button");

/** Puts a row's name at each of these heights in turn, a browser's layout. */
function place(row: HTMLDetailsElement, ...tops: number[]) {
  const read = jest.spyOn(row.querySelector("summary")!, "getBoundingClientRect");
  for (const top of tops) read.mockReturnValueOnce({ top } as DOMRect);
  return read;
}

describe("HardwareRows", () => {
  it("wraps the rows in one box, the pause button first", () => {
    const { list, one, two } = setup();
    expect(list).toHaveClass("rows");
    expect([...list.children].slice(0, 3)).toEqual([pause(), one, two]);
  });

  describe("a press", () => {
    it("opens a shut row", () => {
      const { two } = setup();
      fireEvent.click(screen.getByText("Two"));
      expect(two.open).toBe(true);
    });

    it("leaves the open row open, so there is always a picture", () => {
      const { one } = setup();
      fireEvent.click(screen.getByText("One"));
      expect(one.open).toBe(true);
      expect(scrollBy).not.toHaveBeenCalled();
    });

    it("takes the browser's own toggle over in both cases, or the two would undo each other", () => {
      setup();
      // fireEvent answers false for an event whose default was prevented.
      expect(fireEvent.click(screen.getByText("Two"))).toBe(false);
      expect(fireEvent.click(screen.getByText("One"))).toBe(false);
    });

    it("counts anywhere on the row's name, its whole width, not its letters alone", () => {
      const { two } = setup();
      fireEvent.click(two.querySelector("summary")!);
      expect(two.open).toBe(true);
    });

    it("does nothing inside an open row's words, and leaves that press to the browser", () => {
      const { one } = setup();
      expect(fireEvent.click(screen.getByText("First words"))).toBe(true);
      expect(one.open).toBe(true);
    });

    it("does nothing between the rows", () => {
      const { one, two } = setup();
      expect(fireEvent.click(screen.getByText("Not a row"))).toBe(true);
      expect([one.open, two.open]).toEqual([true, false]);
    });

    it("leaves alone a summary that is in no row", () => {
      const { list } = setup();
      const stray = document.createElement("summary");
      list.append(stray);
      expect(fireEvent.click(stray)).toBe(true);
      stray.remove();
    });
  });

  describe("the pressed row's place", () => {
    it("moves the page by as much as the row above it folded, at once", () => {
      const { two } = setup();
      place(two, 250, -340);
      fireEvent.click(screen.getByText("Two"));
      // From 250 to 340 above the screen: back up by the difference, and not
      // smoothly, whatever the page's own scroll behaviour is.
      expect(scrollBy).toHaveBeenCalledWith({ top: -590, behavior: "instant" });
      expect(scrollBy).toHaveBeenCalledTimes(1);
    });

    it("moves nothing when the row did not move", () => {
      const { two } = setup();
      place(two, 250, 250);
      fireEvent.click(screen.getByText("Two"));
      expect(scrollBy).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
    });

    it("is read before the row opens and again after", () => {
      const { two } = setup();
      const open: boolean[] = [];
      jest.spyOn(two.querySelector("summary")!, "getBoundingClientRect").mockImplementation(() => {
        open.push(two.open);
        return { top: 0 } as DOMRect;
      });
      fireEvent.click(screen.getByText("Two"));
      expect(open).toEqual([false, true]);
    });
  });

  describe("the shut rows' pictures", () => {
    const loading = () =>
      screen.getAllByRole("img").map((img) => (img as HTMLImageElement).loading);

    it("wait until the rows are a screen away", () => {
      const { list } = setup();
      const [near] = FakeIntersection.all;
      expect(near!.targets).toEqual([list]);
      expect(near!.options.rootMargin).toBe(NEAR_MARGIN);
      near!.callback([{ isIntersecting: false }]);
      expect(near!.disconnected).toBe(false);
      for (const img of screen.getAllByRole("img")) expect(img).toHaveAttribute("loading", "lazy");
    });

    it("all load then, the open row's with them, and it stops watching", () => {
      setup();
      const [near] = FakeIntersection.all;
      near!.callback([{ isIntersecting: true }]);
      expect(loading()).toEqual(["eager", "eager"]);
      expect(near!.disconnected).toBe(true);
    });

    it("go by the newest word when two come at once", () => {
      setup();
      const [near] = FakeIntersection.all;
      near!.callback([{ isIntersecting: true }, { isIntersecting: false }]);
      expect(near!.disconnected).toBe(false);
      near!.callback([{ isIntersecting: false }, { isIntersecting: true }]);
      expect(near!.disconnected).toBe(true);
    });

    it("are watched for no longer once the page has gone", () => {
      const { unmount } = setup();
      const [near] = FakeIntersection.all;
      unmount();
      expect(near!.disconnected).toBe(true);
    });
  });
  describe("the turns", () => {
    const seen = () => FakeIntersection.all[1]!;
    const turn = (target: Element, pseudoElement = "::before") => {
      const event = new Event("animationiteration", { bubbles: true });
      Object.assign(event, { pseudoElement });
      act(() => {
        target.dispatchEvent(event);
      });
    };

    it("wait, with their pause button, until the rows are on screen", () => {
      const { list } = setup();
      expect(list).toHaveAttribute("data-timer", "held");
      expect(pause()).toHaveAccessibleName("Pause automatic advance");
      expect(pause()).toHaveAttribute("aria-pressed", "false");
      expect(seen().targets).toEqual([list]);
      expect(seen().options.threshold).toBe(IN_VIEW);
      act(() => seen().callback([{ isIntersecting: true }]));
      expect(list).toHaveAttribute("data-timer", "running");
      act(() => seen().callback([{ isIntersecting: true }, { isIntersecting: false }]));
      expect(list).toHaveAttribute("data-timer", "held");
    });

    it("hold while paused, and the button says so, then run again", () => {
      const { list } = setup();
      act(() => seen().callback([{ isIntersecting: true }]));
      const playing = pause().innerHTML;
      fireEvent.click(pause());
      expect(list).toHaveAttribute("data-timer", "held");
      expect(pause()).toHaveAttribute("aria-pressed", "true");
      expect(pause().innerHTML).not.toBe(playing);
      fireEvent.click(pause());
      expect(list).toHaveAttribute("data-timer", "running");
      expect(pause().innerHTML).toBe(playing);
    });

    // jsdom has no PointerEvent: a MouseEvent of the name carries the button.
    const pointer = (target: Element, type: string, button = 0) =>
      act(() => {
        target.dispatchEvent(new MouseEvent(type, { bubbles: true, button }));
      });

    it.each(["pointerup", "pointercancel", "dragstart"])(
      "hold while the list is pressed, and run on at %s, wherever it lands",
      (release) => {
        const { list, two } = setup();
        act(() => seen().callback([{ isIntersecting: true }]));
        pointer(two, "pointerdown");
        expect(list).toHaveAttribute("data-timer", "held");
        pointer(document.body, release);
        expect(list).toHaveAttribute("data-timer", "running");
      },
    );

    it("run on under a right press, whose release the browser's menu may keep", () => {
      const { list, two } = setup();
      act(() => seen().callback([{ isIntersecting: true }]));
      pointer(two, "pointerdown", 2);
      expect(list).toHaveAttribute("data-timer", "running");
    });

    it("stay paused through a press, and off screen through one", () => {
      const { list, two } = setup();
      act(() => seen().callback([{ isIntersecting: true }]));
      fireEvent.click(pause());
      pointer(two, "pointerdown");
      pointer(two, "pointerup");
      expect(list).toHaveAttribute("data-timer", "held");
      fireEvent.click(pause());
      act(() => seen().callback([{ isIntersecting: false }]));
      pointer(two, "pointerdown");
      pointer(two, "pointerup");
      expect(list).toHaveAttribute("data-timer", "held");
    });

    it("open the next row on each turn of the line, and the first after the last", () => {
      const { one, two } = setup();
      turn(one.querySelector("summary")!);
      expect(two.open).toBe(true);
      one.open = false;
      turn(two.querySelector("summary")!);
      expect(one.open).toBe(true);
    });

    it("are moved on by the line alone, a pseudo-element's animation, and no other", () => {
      const { one, two } = setup();
      turn(one.querySelector("p")!, "");
      expect(two.open).toBe(false);
    });

    it("never start under reduced motion: no timer and no button", () => {
      media.still = true;
      const { list } = setup();
      expect(list).not.toHaveAttribute("data-timer");
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("start when reduced motion is turned off, and stop when it is turned on", () => {
      media.still = true;
      const { list } = setup();
      media.still = false;
      act(() => media.heard[0]!({ matches: false }));
      expect(list).toHaveAttribute("data-timer", "held");
      media.still = true;
      act(() => media.heard[0]!({ matches: true }));
      expect(list).not.toHaveAttribute("data-timer");
    });

    it("end for good at a press on a row, the button with them", () => {
      const { list } = setup();
      fireEvent.click(screen.getByText("Two"));
      expect(list).not.toHaveAttribute("data-timer");
      expect(screen.queryByRole("button")).toBeNull();
      act(() => media.heard[0]!({ matches: false }));
      expect(list).not.toHaveAttribute("data-timer");
    });

    it("end at a press on the open row as well", () => {
      const { list } = setup();
      fireEvent.click(screen.getByText("One"));
      expect(list).not.toHaveAttribute("data-timer");
    });

    it("are not ended by the pause button", () => {
      const { list } = setup();
      fireEvent.click(pause());
      expect(list).toHaveAttribute("data-timer");
    });

    it("leave no press listener on the window once the page has gone", () => {
      const added = jest.spyOn(window, "addEventListener");
      const dropped = jest.spyOn(window, "removeEventListener");
      const presses = (spy: jest.SpyInstance) =>
        spy.mock.calls.filter(([type]) => /^(pointer|dragstart)/.test(type)).map(([, fn]) => fn);
      setup().unmount();
      expect(presses(added)).toHaveLength(3);
      expect(presses(dropped)).toEqual(presses(added));
      added.mockRestore();
      dropped.mockRestore();
    });

    it("stop listening once the page has gone", () => {
      const { one, two, unmount } = setup();
      const summary = one.querySelector("summary")!;
      unmount();
      expect(seen().disconnected).toBe(true);
      expect(media.dropped).toBe(1);
      summary.dispatchEvent(
        Object.assign(new Event("animationiteration"), { pseudoElement: "::before" }),
      );
      expect(two.open).toBe(false);
    });
  });

  describe("the way the pictures slide", () => {
    it("is not said on load", () => {
      const { list } = setup();
      expect(list).not.toHaveAttribute("data-from");
    });

    it("is from below when the row that opens is further down, and from above when further up", () => {
      const { list, one } = setup();
      fireEvent.click(screen.getByText("Two"));
      expect(list).toHaveAttribute("data-from", "below");
      one.open = false;
      fireEvent.click(screen.getByText("One"));
      expect(list).toHaveAttribute("data-from", "above");
    });

    // Said a step later, the new picture started after the rest of the change.
    it("is said before the row opens, so both pictures start together", () => {
      const { list, two } = setup();
      const own = Object.getOwnPropertyDescriptor(HTMLDetailsElement.prototype, "open")!;
      let said: string | undefined;
      Object.defineProperty(two, "open", {
        configurable: true,
        get: () => own.get!.call(two) as boolean,
        set(value: boolean) {
          said = list.dataset.from;
          own.set!.call(two, value);
        },
      });
      fireEvent.click(screen.getByText("Two"));
      expect(said).toBe("below");
      expect(two.open).toBe(true);
    });

    it("is said by a turn as well", () => {
      const { list, one } = setup();
      const event = Object.assign(new Event("animationiteration", { bubbles: true }), {
        pseudoElement: "::before",
      });
      act(() => {
        one.querySelector("summary")!.dispatchEvent(event);
      });
      expect(list).toHaveAttribute("data-from", "below");
    });
  });

  describe("a row shutting above the pressed one", () => {
    it("shuts at once below lg, so the page can move with it in the same frame", () => {
      const { one } = setup();
      fireEvent.click(screen.getByText("Two"));
      expect(one).toHaveAttribute("data-snap");
    });

    it("glides from lg, where the list keeps its height", () => {
      media.beside = true;
      const { one } = setup();
      fireEvent.click(screen.getByText("Two"));
      expect(one).not.toHaveAttribute("data-snap");
    });

    it("but one shutting below the pressed one always glides", () => {
      const { one, two } = setup();
      one.open = false;
      two.open = true;
      fireEvent.click(screen.getByText("One"));
      expect(two).not.toHaveAttribute("data-snap");
    });

    it("glides again the next time", () => {
      const { one, two } = setup();
      fireEvent.click(screen.getByText("Two"));
      one.open = false;
      fireEvent.click(screen.getByText("One"));
      expect(one).not.toHaveAttribute("data-snap");
      expect(two).not.toHaveAttribute("data-snap");
    });
  });
});
