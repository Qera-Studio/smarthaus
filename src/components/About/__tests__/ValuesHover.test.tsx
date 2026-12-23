import { fireEvent, render, screen } from "@testing-library/react";

import { ValuesHover } from "../ValuesHover";

// The hover rule of 2026-10-07. jsdom does not run the native `name` exclusivity:
// e2e/about.spec.ts checks one-at-a-time in real browsers.

// jsdom has no PointerEvent, and fireEvent's fallback drops pointerType, the one field read.
class FakePointerEvent extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? "";
  }
}

beforeAll(() => {
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: FakePointerEvent });
});

function setup() {
  render(
    <ValuesHover className="list">
      <details data-testid="one">
        <summary>One</summary>
        <p>First answer</p>
      </details>
      <details data-testid="two">
        <summary>Two</summary>
        <p>Second answer</p>
      </details>
      <p data-testid="outside">Not a row</p>
    </ValuesHover>,
  );
  return {
    one: screen.getByTestId("one") as HTMLDetailsElement,
    two: screen.getByTestId("two") as HTMLDetailsElement,
  };
}

// Each event a little further down, as a real pointer is: the island ignores a boundary event at
// the spot a row opened at (see "the list moving under a still mouse").
let travel = 0;
const step = () => ({ clientX: 10, clientY: (travel += 10) });
const hover = (el: Element, pointerType: string) =>
  fireEvent.pointerOver(el, { pointerType, ...step() });
const leave = (el: Element, to: Element, pointerType = "mouse") =>
  fireEvent.pointerOut(el, { pointerType, relatedTarget: to, ...step() });

describe("ValuesHover", () => {
  it("passes its class to the wrapper", () => {
    const { container } = render(
      <ValuesHover className="list">
        <span />
      </ValuesHover>,
    );
    expect(container.firstElementChild).toHaveClass("list");
  });

  it("adds no control of its own: no role, no tab stop", () => {
    // The rows' own <summary> elements are the controls; the wrapper only listens.
    const { container } = render(
      <ValuesHover>
        <span />
      </ValuesHover>,
    );
    const wrapper = container.firstElementChild!;
    expect(wrapper.tagName).toBe("DIV");
    expect(wrapper).not.toHaveAttribute("role");
    expect(wrapper).not.toHaveAttribute("tabindex");
  });

  it("opens a row a mouse moves onto", () => {
    const { one } = setup();
    hover(screen.getByText("One"), "mouse");
    expect(one.open).toBe(true);
  });

  it("opens a row from anywhere inside it, not only its summary", () => {
    const { two } = setup();
    hover(screen.getByText("Second answer"), "mouse");
    expect(two.open).toBe(true);
  });

  it.each(["touch", "pen", ""])("does nothing for a %s pointer", (pointerType) => {
    const { one } = setup();
    hover(screen.getByText("One"), pointerType);
    expect(one.open).toBe(false);
  });

  // 2026-10-07: closing on leaving replaced the earlier rule that a hovered row stays open.
  // Within a row, pointerout fires from the summary to the answer below it.
  it.each([
    ["closes a row the hover opened when the mouse leaves it", "Not a row", "mouse", false],
    ["keeps it open while the mouse moves within the same row", "First answer", "mouse", true],
    ["ignores a touch leaving a row", "Not a row", "touch", true],
  ])("%s", (_name, to, pointerType, open) => {
    const { one } = setup();
    hover(screen.getByText("One"), "mouse");
    leave(screen.getByText("One"), screen.getByText(to), pointerType);
    expect(one.open).toBe(open);
  });

  it("hands over from one row to the next as the mouse travels down", () => {
    const { one, two } = setup();
    hover(screen.getByText("One"), "mouse");
    leave(screen.getByText("One"), screen.getByText("Two"));
    hover(screen.getByText("Two"), "mouse");
    expect(one.open).toBe(false);
    expect(two.open).toBe(true);
  });

  it("leaves a row the visitor clicked open when the mouse moves on", () => {
    const { one } = setup();
    hover(screen.getByText("One"), "mouse");
    fireEvent.click(screen.getByText("One"));
    leave(screen.getByText("One"), screen.getByTestId("outside"));
    expect(one.open).toBe(true);
  });

  it("never closes a row it did not open", () => {
    // Opened by a tap or the keyboard, then crossed by a mouse.
    const { one } = setup();
    one.open = true;
    leave(screen.getByText("One"), screen.getByTestId("outside"));
    expect(one.open).toBe(true);
  });

  it("leaves an open row alone when hovered again", () => {
    // Re-setting `open` would fire another toggle event for nothing.
    const { one } = setup();
    one.open = true;
    const toggle = jest.fn();
    one.addEventListener("toggle", toggle);
    hover(screen.getByText("One"), "mouse");
    expect(one.open).toBe(true);
    expect(toggle).not.toHaveBeenCalled();
  });

  it("ignores the mouse outside any row", () => {
    const { one, two } = setup();
    hover(screen.getByTestId("outside"), "mouse");
    expect(one.open).toBe(false);
    expect(two.open).toBe(false);
  });

  describe("the list moving under a still mouse", () => {
    // Opening a row slides the list up, and Chrome fires boundary events for that with the pointer
    // where it was (e2e/about.spec.ts, flaky on CI 2026-11-02).
    const at = (x: number, y: number) => ({ pointerType: "mouse", clientX: x, clientY: y });
    const over = (el: Element, x: number, y: number) => fireEvent.pointerOver(el, at(x, y));
    const out = (el: Element, to: Element, x: number, y: number) =>
      fireEvent.pointerOut(el, { ...at(x, y), relatedTarget: to });

    it("keeps a row open when it slides out from under a mouse at rest", () => {
      const { one, two } = setup();
      over(screen.getByText("One"), 10, 20);
      out(screen.getByText("One"), two, 10, 20);
      expect(one.open).toBe(true);
    });

    it("does not open the row that slides in under it", () => {
      const { two } = setup();
      over(screen.getByText("One"), 10, 20);
      over(screen.getByText("Two"), 10, 20);
      expect(two.open).toBe(false);
    });

    it("still closes the row when the mouse really moves off it", () => {
      const { one, two } = setup();
      over(screen.getByText("One"), 10, 20);
      out(screen.getByText("One"), two, 10, 60);
      expect(one.open).toBe(false);
    });

    it("closes the row on the mouse's first real move after the slide, from the row it rests on", () => {
      // The slide carried One out from under the mouse onto Two; leaving from there used to leave
      // One open with the mouse long gone, against the 2026-10-07 rule.
      const { one, two } = setup();
      over(screen.getByText("One"), 10, 20);
      out(screen.getByText("One"), two, 10, 20);
      over(screen.getByText("Two"), 10, 20);
      out(screen.getByText("Two"), screen.getByTestId("outside"), 10, 60);
      expect(one.open).toBe(false);
      expect(two.open).toBe(false);
    });

    it("still opens the next row when the mouse really moves onto it", () => {
      const { two } = setup();
      over(screen.getByText("One"), 10, 20);
      over(screen.getByText("Two"), 10, 60);
      expect(two.open).toBe(true);
    });

    it("does not depend on pointermove coming before or after", () => {
      // CI's Chrome sends the move first, a local one after; either way the
      // real hover on the second row opens it.
      const { two } = setup();
      over(screen.getByText("One"), 10, 20);
      fireEvent.pointerMove(screen.getByText("Two"), at(10, 60));
      over(screen.getByText("Two"), 10, 60);
      expect(two.open).toBe(true);
    });

    it("forgets the spot once the row has closed, so coming back reopens it", () => {
      const { one, two } = setup();
      over(screen.getByText("One"), 10, 20);
      out(screen.getByText("One"), two, 10, 60);
      over(screen.getByText("One"), 10, 20);
      expect(one.open).toBe(true);
    });

    it("judges the spot on the page, so a scroll then a hover at the same screen point opens", () => {
      // A hover that scrolls the list first can bring the next row to the
      // screen point the last one opened at (e2e sweep, 2026-11-02).
      const { two } = setup();
      over(screen.getByText("One"), 10, 20);
      window.scrollY = 200;
      try {
        over(screen.getByText("Two"), 10, 20);
      } finally {
        window.scrollY = 0;
      }
      expect(two.open).toBe(true);
    });

    it("keeps the spot where the mouse last was over the row, so a scroll's move then a real one inside it still holds", () => {
      // PR #92's CI, 2026-12-18: the scroll's own move opened the fifth value at the old point, the
      // real move stayed inside it, and the fold above carried it from under the still mouse.
      const { one, two } = setup();
      over(screen.getByText("One"), 10, 20);
      fireEvent.pointerMove(screen.getByText("First answer"), at(10, 50));
      out(screen.getByText("One"), two, 10, 50);
      expect(one.open).toBe(true);
    });

    it("moves the spot only for a move inside the row, so leaving it still closes", () => {
      // CI's Chrome sends the move before the boundary events: a move onto
      // Two is not a move inside One.
      const { one, two } = setup();
      over(screen.getByText("One"), 10, 20);
      fireEvent.pointerMove(screen.getByText("Two"), at(10, 60));
      out(screen.getByText("One"), two, 10, 60);
      expect(one.open).toBe(false);
    });

    it("takes no spot from a touch moving inside the row", () => {
      const { one, two } = setup();
      over(screen.getByText("One"), 10, 20);
      fireEvent.pointerMove(screen.getByText("First answer"), {
        pointerType: "touch",
        clientX: 10,
        clientY: 50,
      });
      out(screen.getByText("One"), two, 10, 50);
      expect(one.open).toBe(false);
    });

    it("re-anchors on each row it opens", () => {
      const { two, one } = setup();
      over(screen.getByText("One"), 10, 20);
      over(screen.getByText("Two"), 10, 60);
      // The list shifts under the mouse resting on Two.
      out(screen.getByText("Two"), one, 10, 60);
      expect(two.open).toBe(true);
    });
  });

  describe("a click after the hover", () => {
    const click = (text: string) => fireEvent.click(screen.getByText(text));

    // fireEvent returns false when the event's default was prevented.
    it.each([
      ["does not shut the row the hover just opened", "mouse", "One", false],
      ["leaves a click on another row alone", "mouse", "Two", true],
      ["leaves a click inside the answer alone", "mouse", "First answer", true],
      ["never swallows a click after a touch has passed over the row", "touch", "One", true],
    ])("%s", (_name, pointerType, target, kept) => {
      setup();
      hover(screen.getByText("One"), pointerType);
      expect(click(target)).toBe(kept);
    });

    it("closes it on the next click, as a plain <details> would", () => {
      setup();
      hover(screen.getByText("One"), "mouse");
      click("One");
      expect(click("One")).toBe(true);
    });

    it("leaves a click alone when no hover opened the row", () => {
      // Touch, keyboard, or a row already open before the mouse arrived.
      setup();
      expect(click("Two")).toBe(true);
    });
  });
});
