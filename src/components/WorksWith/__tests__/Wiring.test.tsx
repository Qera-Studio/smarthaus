import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { stubBrowser, type FakeBrowser } from "../../../__tests__/helpers/browser";
import { Wiring, type WiringNode } from "../Wiring";

let mockPath = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

/**
 * The diagram's client island (Shivanshu, 2026-11-16). jsdom draws no CSS, so
 * the geometry is styles.test.ts's and e2e/works-with.spec.ts's; what is
 * here is behaviour: which row each tab and wire takes, what is picked and
 * what the panel says, which wire carries the bar, what a reader is told and
 * when, the cycle and its pause, and what reduced motion leaves out. The
 * middle is a label with no card of its own (Shivanshu, 2026-12-19).
 */

const node = (id: string, name: string, title: string): WiringNode => ({
  id,
  name,
  href: `/solutions/${id}`,
  pair: {
    with: id,
    title,
    trigger: `${title} trigger`,
    action: `${title} action`,
    body: `${title} body`,
  },
});

const NODES = [
  node("smart-lock", "Smart lock", "Let them in"),
  node("garage", "Garage", "At the gate"),
  node("lighting", "Lighting", "Light the path"),
];

const CENTRE = { id: "cameras", name: "Cameras" };

let browser: FakeBrowser;

beforeEach(() => {
  browser = stubBrowser();
  mockPath = "/";
});

function draw(nodes = NODES) {
  return render(<Wiring centre={CENTRE} nodes={nodes} />);
}

/** The tabs: the middle is no button. */
const buttons = () => Array.from(document.querySelectorAll<HTMLButtonElement>("[data-node]"));
const shown = () => document.querySelector("[data-shown]")!;
const live = () => document.querySelector("[aria-live]")!;
const pauseButton = () => screen.queryByRole("button", { name: "Pause the animation" });
const tab = (name: string) => screen.getByRole("button", { name: `${name}, works with Cameras` });
const wires = () => Array.from(document.querySelector(".wires")!.children);
const wire = (slot: string) => document.querySelector(`.wire[data-slot="${slot}"]`)!;
const bars = (el: Element) => Array.from(el.children).map((c) => c.className);
const onScreen = () => act(() => browser.intersect({ isIntersecting: true }));
const running = () => document.querySelector("[data-running]");
const middle = () => document.querySelector(".centre")!;

describe("Wiring", () => {
  describe("the middle and the tabs", () => {
    it("puts the page's own solution first, named by its menu label, as a label", () => {
      draw();
      expect(middle()).toHaveTextContent("Cameras");
      expect(middle().tagName).toBe("DIV");
      expect(screen.queryByRole("button", { name: "Cameras" })).toBeNull();
    });

    // Shivanshu, 2026-12-19: no card for the page's own solution, so nothing to pick.
    it("gives the middle no pressed state and no place in the arrows' walk", () => {
      draw();
      expect(middle()).not.toHaveAttribute("aria-pressed");
      expect(middle()).not.toHaveAttribute("data-node");
      expect(middle()).not.toHaveAttribute("tabindex");
    });

    it("lists the solutions it pairs with as tabs, in the order given, one list item each", () => {
      draw();
      const list = screen.getByRole("list");
      expect(within(list).getAllByRole("listitem")).toHaveLength(NODES.length);
      expect(buttons().map((n) => n.textContent)).toEqual(["Smart lock", "Garage", "Lighting"]);
      for (const button of buttons()) expect(button).toHaveClass("tab");
    });

    it("names each tab for what it does with the middle, its visible label first (WCAG 2.5.3)", () => {
      draw();
      for (const button of buttons()) {
        expect(button.getAttribute("aria-label")).toBe(`${button.textContent}, works with Cameras`);
      }
    });

    it("gives every button a pressed state, and one only is pressed", () => {
      draw();
      for (const button of buttons()) expect(button).toHaveAttribute("aria-pressed");
      expect(buttons().filter((n) => n.getAttribute("aria-pressed") === "true")).toHaveLength(1);
    });

    it("draws each icon from the solution's own id, hidden from a screen reader", () => {
      draw();
      const icons = Array.from(document.querySelectorAll("[data-icon]"));
      expect(icons.map((i) => i.getAttribute("data-icon"))).toEqual([
        "cameras",
        "smart-lock",
        "garage",
        "lighting",
      ]);
      for (const icon of icons) expect(icon).toHaveAttribute("aria-hidden", "true");
    });

    // Shivanshu, 2026-11-16: no glowing ring or circle on a component, and no dot.
    it("puts nothing on a tab but its icon and its name", () => {
      draw();
      for (const button of buttons()) {
        expect(Array.from(button.children).map((c) => c.className)).toEqual(["icon", "label"]);
      }
      expect(Array.from(middle().children).map((c) => c.className)).toEqual(["icon", "centreName"]);
      expect(document.querySelector(".halo")).toBeNull();
    });

    it.each([
      [1, ["middle"]],
      [2, ["top", "bottom"]],
      [3, ["top", "middle", "bottom"]],
    ])("sets %i tab(s) in the rows that keep it symmetrical: %j", (count, rows) => {
      draw(NODES.slice(0, count));
      const places = Array.from(document.querySelectorAll("li"));
      expect(places.map((li) => li.getAttribute("data-slot"))).toEqual(rows);
      expect(wires().map((w) => w.getAttribute("data-slot"))).toEqual(rows);
    });
  });

  describe("the wires", () => {
    it("are decoration, one per tab, hidden from a screen reader", () => {
      draw();
      expect(document.querySelector(".wires")).toHaveAttribute("aria-hidden", "true");
      expect(wires()).toHaveLength(NODES.length);
    });

    // Shivanshu, 2026-11-16: the line itself a glowing progress bar.
    it("carry the progress bar on the picked tab's wire only while it cycles: up, then across", () => {
      draw();
      expect(bars(wire("top"))).toEqual(["rise", "run"]);
      expect(bars(wire("middle"))).toEqual([]);
      expect(bars(wire("bottom"))).toEqual([]);
      for (const w of wires()) expect(w).not.toHaveAttribute("data-lit");
    });

    it("move the bar to the next wire with the panel, straight across on the middle one", () => {
      draw();
      onScreen();
      fireEvent.animationEnd(running()!);
      expect(bars(wire("top"))).toEqual([]);
      expect(bars(wire("middle"))).toEqual(["run"]);
      fireEvent.animationEnd(running()!);
      expect(bars(wire("bottom"))).toEqual(["rise", "run"]);
    });

    it("light the picked wire end to end, with no bar, once a tab is picked by hand", () => {
      draw();
      fireEvent.click(tab("Lighting"));
      expect(wire("bottom")).toHaveAttribute("data-lit");
      expect(document.querySelectorAll("[data-lit]")).toHaveLength(1);
      expect(document.querySelector(".rise, .run")).toBeNull();
    });

    it("light the one wire there is, with nothing to cycle", () => {
      draw(NODES.slice(0, 1));
      expect(wire("middle")).toHaveAttribute("data-lit");
      expect(bars(wire("middle"))).toEqual([]);
    });
  });

  describe("the panel", () => {
    it("opens on the first pair", () => {
      draw();
      expect(tab("Smart lock")).toHaveAttribute("aria-pressed", "true");
      expect(shown()).toHaveAttribute("data-panel", "smart-lock");
      expect(within(shown() as HTMLElement).getByRole("heading", { level: 3 })).toHaveTextContent(
        "Let them in",
      );
    });

    it("has every panel in the page, one shown: the box is as tall as the longest", () => {
      draw();
      expect(document.querySelectorAll("[data-panel]")).toHaveLength(NODES.length);
      expect(document.querySelectorAll("[data-shown]")).toHaveLength(1);
    });

    it("says what a pair does: its title, when, then, what it means, and where to read more", () => {
      draw();
      fireEvent.click(tab("Garage"));
      const panel = shown() as HTMLElement;
      expect(panel).toHaveAttribute("data-panel", "garage");
      expect(within(panel).getByText("Garage")).toBeInTheDocument();
      expect(within(panel).getByRole("heading", { level: 3 })).toHaveTextContent("At the gate");
      expect(panel).toHaveTextContent("When At the gate trigger");
      expect(panel).toHaveTextContent("Then At the gate action");
      expect(within(panel).getByText("At the gate body")).toBeInTheDocument();
      expect(within(panel).getByRole("link", { name: "Explore Garage" })).toHaveAttribute(
        "href",
        "/solutions/garage",
      );
    });

    // Row 205: the link said "Explore المرآب" on every Arabic page (WCAG 3.1.2).
    it("names the link in the page's own language", () => {
      mockPath = "/ar/solutions/cameras";
      render(
        <Wiring
          centre={{ id: "cameras", name: "الكاميرات" }}
          nodes={[node("garage", "المرآب", "عند البوابة")]}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "المرآب، يعمل مع الكاميرات" }));
      const link = within(shown() as HTMLElement).getByRole("link", { name: "استكشف المرآب" });
      expect(link).toHaveAttribute("href", "/ar/solutions/garage");
      expect(link).not.toHaveTextContent("Explore");
    });

    // Shivanshu, 2026-11-16: the link pinned to the card's bottom left.
    it("puts each link in a box of its own, last in its card, for the stylesheet to pin to the foot", () => {
      draw();
      for (const id of ["smart-lock", "garage", "lighting"]) {
        const card = document.querySelector(`[data-panel="${id}"]`)!;
        const foot = card.lastElementChild!;
        expect(foot).toHaveClass("cta");
        expect(foot.children).toHaveLength(1);
        expect(foot.firstElementChild!.tagName).toBe("A");
      }
    });

    it("draws each link as the light button made for a dark ground", () => {
      draw();
      for (const link of document.querySelectorAll("[data-panel] a")) {
        expect(link).toHaveAttribute("data-variant", "inverse");
        expect(link).toHaveAttribute("data-size", "sm");
      }
    });

    it("bolds When and Then, the chips' own words, and hides the arrow between them", () => {
      draw();
      const strong = Array.from(shown().querySelectorAll("strong")).map((s) => s.textContent);
      expect(strong).toEqual(["When", "Then"]);
      expect(shown().querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    });

    it("has no card for the page's own solution", () => {
      draw();
      expect(document.querySelector('[data-panel="cameras"]')).toBeNull();
    });

    it("moves the pressed state with the pick", () => {
      draw();
      fireEvent.click(tab("Lighting"));
      expect(tab("Lighting")).toHaveAttribute("aria-pressed", "true");
      expect(tab("Smart lock")).toHaveAttribute("aria-pressed", "false");
    });

    it("holds the pause button in the card, after every card's content", () => {
      draw();
      const panel = pauseButton()!.parentElement!;
      expect(panel).toHaveClass("panel");
      for (const card of panel.querySelectorAll("[data-panel]")) {
        expect(card.compareDocumentPosition(pauseButton()!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      }
    });
  });

  describe("what a screen reader hears", () => {
    it("has one polite live region, empty until someone picks", () => {
      draw();
      expect(document.querySelectorAll("[aria-live]")).toHaveLength(1);
      expect(live()).toHaveAttribute("aria-live", "polite");
      expect(live()).toHaveTextContent("");
    });

    it("announces a picked pair: who, what, when and then", () => {
      draw();
      fireEvent.click(tab("Smart lock"));
      expect(live()).toHaveTextContent(
        "Smart lock: Let them in. When Let them in trigger. Then Let them in action.",
      );
    });

    it("announces nothing when the cycle moves the panel on: it would talk every few seconds", () => {
      draw();
      onScreen();
      fireEvent.animationEnd(running()!);
      expect(shown()).toHaveAttribute("data-panel", "garage");
      expect(live()).toHaveTextContent("");
    });
  });

  describe("the keyboard", () => {
    it("walks the tabs with the arrows, in order, wrapping both ways", () => {
      draw();
      const all = buttons();
      act(() => all[0]!.focus());
      fireEvent.keyDown(all[0]!, { key: "ArrowDown" });
      expect(document.activeElement).toBe(all[1]);
      fireEvent.keyDown(all[1]!, { key: "ArrowRight" });
      expect(document.activeElement).toBe(all[2]);
      fireEvent.keyDown(all[2]!, { key: "ArrowUp" });
      expect(document.activeElement).toBe(all[1]);
      fireEvent.keyDown(all[1]!, { key: "ArrowLeft" });
      expect(document.activeElement).toBe(all[0]);
      fireEvent.keyDown(all[0]!, { key: "ArrowUp" });
      expect(document.activeElement).toBe(all.at(-1));
      fireEvent.keyDown(all.at(-1)!, { key: "ArrowDown" });
      expect(document.activeElement).toBe(all[0]);
    });

    it("swaps left and right in Arabic, where the diagram is mirrored", () => {
      document.documentElement.setAttribute("dir", "rtl");
      try {
        draw();
        const all = buttons();
        act(() => all[0]!.focus());
        fireEvent.keyDown(all[0]!, { key: "ArrowLeft" });
        expect(document.activeElement).toBe(all[1]);
        fireEvent.keyDown(all[1]!, { key: "ArrowRight" });
        expect(document.activeElement).toBe(all[0]);
        // Up and down are not turned.
        fireEvent.keyDown(all[0]!, { key: "ArrowDown" });
        expect(document.activeElement).toBe(all[1]);
      } finally {
        document.documentElement.removeAttribute("dir");
      }
    });

    it("moves focus without picking: Enter and Space are the buttons' own", () => {
      draw();
      fireEvent.keyDown(tab("Smart lock"), { key: "ArrowDown" });
      expect(tab("Garage")).toHaveAttribute("aria-pressed", "false");
      expect(tab("Smart lock")).toHaveAttribute("aria-pressed", "true");
    });

    it("leaves every other key to the page", () => {
      draw();
      const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
      act(() => {
        buttons()[0]!.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(false);
    });

    it("keeps an arrow from scrolling the page", () => {
      draw();
      const event = new KeyboardEvent("keydown", {
        key: "ArrowDown",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        buttons()[0]!.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(true);
    });
  });

  describe("the cycle", () => {
    it("waits until the diagram is on screen", () => {
      draw();
      const waiting = document.querySelectorAll(".timer");
      expect(waiting).toHaveLength(1);
      expect(waiting[0]).not.toHaveAttribute("data-running");
      onScreen();
      expect(running()).not.toBeNull();
    });

    it("moves down the column when its timer runs out, and wraps to the top", () => {
      draw();
      onScreen();
      fireEvent.animationEnd(running()!);
      expect(shown()).toHaveAttribute("data-panel", "garage");
      fireEvent.animationEnd(running()!);
      expect(shown()).toHaveAttribute("data-panel", "lighting");
      fireEvent.animationEnd(running()!);
      expect(shown()).toHaveAttribute("data-panel", "smart-lock");
    });

    it("gives each pair a fresh timer", () => {
      draw();
      onScreen();
      const first = running();
      fireEvent.animationEnd(first!);
      expect(running()).not.toBe(first);
    });

    it("stops off screen", () => {
      draw();
      onScreen();
      act(() => browser.intersect({ isIntersecting: false }));
      expect(running()).toBeNull();
    });

    it("stops for good once a tab is picked", () => {
      draw();
      onScreen();
      fireEvent.click(tab("Lighting"));
      expect(document.querySelector(".timer")).toBeNull();
    });

    it("stops for good once a tab has focus", () => {
      draw();
      onScreen();
      fireEvent.focus(tab("Lighting"));
      expect(document.querySelector(".timer")).toBeNull();
      expect(shown()).toHaveAttribute("data-panel", "smart-lock");
      // And the pair it stopped on stays lit.
      expect(wire("top")).toHaveAttribute("data-lit");
    });

    it("stops for good once a mouse is over a tab, but not for a finger passing", () => {
      draw();
      onScreen();
      fireEvent.pointerEnter(tab("Lighting"), { pointerType: "touch" });
      expect(document.querySelector(".timer")).not.toBeNull();
      fireEvent.pointerEnter(tab("Lighting"), { pointerType: "mouse" });
      expect(document.querySelector(".timer")).toBeNull();
    });

    it("has nothing to cycle through with one pair", () => {
      draw(NODES.slice(0, 1));
      onScreen();
      expect(document.querySelector(".timer")).toBeNull();
    });
  });

  describe("the pause button (WCAG 2.2.2)", () => {
    it("is shown once motion is allowed, and starts unpressed", () => {
      draw();
      expect(pauseButton()).toHaveAttribute("aria-pressed", "false");
    });

    it("stops the cycle and the bar, and starts them again", () => {
      const { container } = draw();
      onScreen();
      expect(container.firstElementChild).not.toHaveAttribute("data-paused");
      fireEvent.click(pauseButton()!);
      expect(pauseButton()).toHaveAttribute("aria-pressed", "true");
      expect(container.firstElementChild).toHaveAttribute("data-paused");
      expect(running()).toBeNull();
      // Held where it is, not taken away.
      expect(bars(wire("top"))).toEqual(["rise", "run"]);
      fireEvent.click(pauseButton()!);
      expect(container.firstElementChild).not.toHaveAttribute("data-paused");
      expect(running()).not.toBeNull();
    });

    it("holds the bar off screen too, without being pressed", () => {
      const { container } = draw();
      expect(container.firstElementChild).toHaveAttribute("data-paused");
      expect(pauseButton()).toHaveAttribute("aria-pressed", "false");
    });

    it("carries both glyphs, hidden from a screen reader: the stylesheet shows one", () => {
      draw();
      const glyphs = pauseButton()!.querySelectorAll("svg");
      expect(glyphs).toHaveLength(2);
      for (const glyph of glyphs) expect(glyph).toHaveAttribute("aria-hidden", "true");
    });

    // Shivanshu, 2026-12-21: 2px smaller, 18 from 20, in the same 40px button.
    it("draws each glyph 18px across", () => {
      draw();
      for (const glyph of pauseButton()!.querySelectorAll("svg")) {
        expect(glyph).toHaveAttribute("width", "18");
        expect(glyph).toHaveAttribute("height", "18");
      }
    });
  });

  describe("the observer", () => {
    it("watches the whole stage", () => {
      const { container } = draw();
      const [observer] = browser.observers;
      expect(observer!.observed).toEqual([container.firstElementChild]);
    });

    it("lets its observer go on unmount", () => {
      const { unmount } = draw();
      unmount();
      expect(browser.observers[0]!.disconnected).toBe(true);
    });

    // The one-time draw-in stayed out when the cycle came back (2026-12-19).
    it("never hides the diagram to draw it in", () => {
      const { container } = draw();
      expect(container.firstElementChild).not.toHaveAttribute("data-entrance");
    });
  });

  describe("under reduced motion", () => {
    beforeEach(() => {
      browser.reduced = true;
    });

    it("never cycles and never shows the pause button", () => {
      draw();
      expect(document.querySelector(".timer")).toBeNull();
      expect(pauseButton()).toBeNull();
    });

    it("lights the first pair's wire, still, with no bar", () => {
      draw();
      expect(wire("top")).toHaveAttribute("data-lit");
      expect(document.querySelector(".rise, .run")).toBeNull();
    });

    it("watches nothing", () => {
      draw();
      expect(browser.observers).toHaveLength(0);
    });

    it("still picks, and still tells a screen reader", () => {
      draw();
      fireEvent.click(tab("Garage"));
      expect(shown()).toHaveAttribute("data-panel", "garage");
      expect(wire("middle")).toHaveAttribute("data-lit");
      expect(live()).toHaveTextContent("Garage: At the gate. When At the gate trigger.");
    });
  });
});
