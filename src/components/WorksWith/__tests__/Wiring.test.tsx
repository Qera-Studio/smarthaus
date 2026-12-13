import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { stubBrowser, type FakeBrowser } from "../../../__tests__/helpers/browser";
import { ui } from "../../../content/ui";
import { Wiring, type WiringNode } from "../Wiring";

/**
 * The diagram's client island (Shivanshu, 2026-11-16). jsdom draws no CSS, so
 * the geometry is styles.test.ts's and e2e/works-with.spec.ts's; what is
 * here is behaviour: which row each tab and wire takes, what is picked and
 * what the panel says, which wire is lit, what a reader is told and when,
 * and that nothing changes until the visitor picks (Shivanshu, 2026-12-12).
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

const CENTRE = {
  id: "cameras",
  name: "Cameras",
  line: "See home from anywhere",
  body: "Works with Smart lock, Garage and Lighting, in the same app.",
};

let browser: FakeBrowser;
let pathname = "/solutions/cameras";
jest.mock("next/navigation", () => ({ usePathname: () => pathname }));

beforeEach(() => {
  browser = stubBrowser();
  pathname = "/solutions/cameras";
});

function draw(nodes = NODES) {
  return render(<Wiring centre={CENTRE} nodes={nodes} />);
}

const buttons = () => Array.from(document.querySelectorAll<HTMLButtonElement>("[data-node]"));
const shown = () => document.querySelector("[data-shown]")!;
const live = () => document.querySelector("[aria-live]")!;
const tab = (name: string) => screen.getByRole("button", { name: `${name}, works with Cameras` });
const wires = () => Array.from(document.querySelector(".wires")!.children);
const wire = (slot: string) => document.querySelector(`.wire[data-slot="${slot}"]`)!;
const pressed = () => buttons().find((b) => b.getAttribute("aria-pressed") === "true")!;

describe("Wiring", () => {
  describe("the middle and the tabs", () => {
    it("puts the page's own solution first, named by its menu label", () => {
      draw();
      expect(buttons()[0]).toBe(screen.getByRole("button", { name: "Cameras" }));
      expect(buttons()[0]).toHaveClass("centre");
    });

    it("lists the solutions it pairs with as tabs, in the order given, one list item each", () => {
      draw();
      const list = screen.getByRole("list");
      expect(within(list).getAllByRole("listitem")).toHaveLength(NODES.length);
      expect(
        buttons()
          .slice(1)
          .map((n) => n.textContent),
      ).toEqual(["Smart lock", "Garage", "Lighting"]);
      for (const button of buttons().slice(1)) expect(button).toHaveClass("tab");
    });

    it("names each tab for what it does with the middle, its visible label first (WCAG 2.5.3)", () => {
      draw();
      for (const button of buttons().slice(1)) {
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
      for (const button of buttons().slice(1)) {
        expect(Array.from(button.children).map((c) => c.className)).toEqual(["icon", "label"]);
      }
      expect(Array.from(buttons()[0]!.children).map((c) => c.className)).toEqual([
        "icon",
        "centreName",
      ]);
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

    // Shivanshu, 2026-12-12: the glowing bar that filled a wire is gone.
    it("are empty lines: no bar or glow inside any of them", () => {
      draw();
      for (const w of wires()) expect(w.children).toHaveLength(0);
      fireEvent.click(tab("Smart lock"));
      for (const w of wires()) expect(w.children).toHaveLength(0);
    });

    it("light none of them at rest, the middle being picked", () => {
      draw();
      expect(document.querySelector("[data-lit]")).toBeNull();
    });

    it("light the picked tab's wire end to end, and that one only", () => {
      draw();
      fireEvent.click(tab("Lighting"));
      expect(wire("bottom")).toHaveAttribute("data-lit");
      expect(document.querySelectorAll("[data-lit]")).toHaveLength(1);
    });

    it("move the light with the pick, and put it out when the middle is picked again", () => {
      draw();
      fireEvent.click(tab("Smart lock"));
      expect(wire("top")).toHaveAttribute("data-lit");
      fireEvent.click(tab("Garage"));
      expect(wire("top")).not.toHaveAttribute("data-lit");
      expect(wire("middle")).toHaveAttribute("data-lit");
      fireEvent.click(buttons()[0]!);
      expect(document.querySelector("[data-lit]")).toBeNull();
    });

    it("light the outer two for two pairs, with no wire across the middle", () => {
      draw(NODES.slice(0, 2));
      expect(document.querySelector('.wire[data-slot="middle"]')).toBeNull();
      fireEvent.click(tab("Garage"));
      expect(wire("bottom")).toHaveAttribute("data-lit");
      expect(wire("top")).not.toHaveAttribute("data-lit");
    });

    it("light the one wire there is once its tab is picked", () => {
      draw(NODES.slice(0, 1));
      expect(wire("middle")).not.toHaveAttribute("data-lit");
      fireEvent.click(tab("Smart lock"));
      expect(wire("middle")).toHaveAttribute("data-lit");
    });
  });

  describe("the panel", () => {
    // Shivanshu, 2026-12-12: at rest, the middle's own card, not the first pair.
    it("opens on the middle's own card: its line, and what it pairs with by name", () => {
      draw();
      expect(buttons()[0]).toHaveAttribute("aria-pressed", "true");
      expect(shown()).toHaveAttribute("data-panel", "cameras");
      expect(within(shown() as HTMLElement).getByRole("heading", { level: 3 })).toHaveTextContent(
        CENTRE.line,
      );
      expect(shown()).toHaveTextContent(CENTRE.body);
    });

    it("opens on the middle when nothing is paired", () => {
      draw([]);
      expect(buttons()[0]).toHaveAttribute("aria-pressed", "true");
      expect(shown()).toHaveAttribute("data-panel", "cameras");
    });

    it("has every panel in the page, one shown: the box is as tall as the longest", () => {
      draw();
      expect(document.querySelectorAll("[data-panel]")).toHaveLength(NODES.length + 1);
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
      fireEvent.click(tab("Smart lock"));
      const strong = Array.from(shown().querySelectorAll("strong")).map((s) => s.textContent);
      expect(strong).toEqual(["When", "Then"]);
      expect(shown().querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    });

    it("shows the middle's own line and what it pairs with, with no link", () => {
      draw();
      fireEvent.click(buttons()[0]!);
      const panel = shown() as HTMLElement;
      expect(panel).toHaveAttribute("data-panel", "cameras");
      expect(within(panel).getByRole("heading", { level: 3 })).toHaveTextContent(CENTRE.line);
      expect(within(panel).getByText(CENTRE.body)).toBeInTheDocument();
      expect(within(panel).queryByRole("link")).toBeNull();
    });

    it("moves the pressed state with the pick", () => {
      draw();
      fireEvent.click(tab("Lighting"));
      expect(tab("Lighting")).toHaveAttribute("aria-pressed", "true");
      expect(buttons()[0]).toHaveAttribute("aria-pressed", "false");
      expect(tab("Smart lock")).toHaveAttribute("aria-pressed", "false");
    });

    // Shivanshu, 2026-12-12: it only existed because the panel moved by itself.
    it("has no pause button: the only buttons are the middle and the tabs", () => {
      draw();
      expect(screen.queryByRole("button", { name: /pause/i })).toBeNull();
      expect(screen.getAllByRole("button")).toEqual(buttons());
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

    it("announces the middle by its own line", () => {
      draw();
      fireEvent.click(buttons()[0]!);
      expect(live()).toHaveTextContent("Cameras: See home from anywhere");
    });
  });

  describe("the keyboard", () => {
    it("walks the middle and the tabs with the arrows, in order, wrapping both ways", () => {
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
        act(() => all[1]!.focus());
        fireEvent.keyDown(all[1]!, { key: "ArrowLeft" });
        expect(document.activeElement).toBe(all[2]);
        fireEvent.keyDown(all[2]!, { key: "ArrowRight" });
        expect(document.activeElement).toBe(all[1]);
        // Up and down are not turned.
        fireEvent.keyDown(all[1]!, { key: "ArrowDown" });
        expect(document.activeElement).toBe(all[2]);
      } finally {
        document.documentElement.removeAttribute("dir");
      }
    });

    it("moves focus without picking: Enter and Space are the buttons' own", () => {
      draw();
      fireEvent.keyDown(buttons()[0]!, { key: "ArrowDown" });
      expect(document.activeElement).toBe(tab("Smart lock"));
      expect(buttons()[0]).toHaveAttribute("aria-pressed", "true");
      expect(tab("Smart lock")).toHaveAttribute("aria-pressed", "false");
      expect(live()).toHaveTextContent("");
    });

    it("walks between the middle and a single tab, both ways", () => {
      draw(NODES.slice(0, 1));
      const [centre, only] = buttons();
      act(() => centre!.focus());
      fireEvent.keyDown(centre!, { key: "ArrowUp" });
      expect(document.activeElement).toBe(only);
      fireEvent.keyDown(only!, { key: "ArrowRight" });
      expect(document.activeElement).toBe(centre);
    });

    it("keeps focus on the middle when it has nothing to walk to", () => {
      draw([]);
      act(() => buttons()[0]!.focus());
      fireEvent.keyDown(buttons()[0]!, { key: "ArrowDown" });
      expect(document.activeElement).toBe(buttons()[0]);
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

  // 2.1.0: the words are the page's language, read from its path.
  describe("in Arabic", () => {
    const AR = ui("ar").worksWith;

    beforeEach(() => {
      pathname = "/ar/solutions/cameras";
    });

    it("names each tab for what it does with the middle, in Arabic", () => {
      draw();
      for (const [i, node] of NODES.entries()) {
        expect(buttons()[i + 1]).toHaveAttribute("aria-label", AR.tab(node.name, CENTRE.name));
      }
    });

    it("words the chips in Arabic", () => {
      draw();
      fireEvent.click(buttons()[1]!);
      const strong = Array.from(shown().querySelectorAll("strong")).map((s) => s.textContent);
      expect(strong).toEqual([AR.when, AR.then]);
    });

    it("announces a pick in Arabic", () => {
      draw();
      fireEvent.click(buttons()[2]!);
      expect(live()).toHaveTextContent(
        `Garage: At the gate. ${AR.when} At the gate trigger. ${AR.then} At the gate action.`,
      );
    });

    it("still rests on the middle's own card", () => {
      draw();
      expect(pressed()).toBe(buttons()[0]);
      expect(shown()).toHaveAttribute("data-panel", "cameras");
    });
  });

  // Shivanshu, 2026-12-12: the cycle, its glowing bar, the draw-in and the
  // pause button are gone. Only the visitor changes what is shown.
  describe("nothing moves by itself", () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it("shows the same card, pressed button and wires however long it waits", () => {
      jest.useFakeTimers();
      draw();
      const before = document.body.innerHTML;
      act(() => {
        jest.advanceTimersByTime(60_000);
      });
      expect(document.body.innerHTML).toBe(before);
      expect(pressed()).toBe(buttons()[0]);
    });

    it("holds a pick as long as it waits", () => {
      jest.useFakeTimers();
      draw();
      fireEvent.click(tab("Garage"));
      act(() => {
        jest.advanceTimersByTime(60_000);
      });
      expect(pressed()).toBe(tab("Garage"));
      expect(shown()).toHaveAttribute("data-panel", "garage");
    });

    it("moves nothing on an animation's end: no animation is a timer", () => {
      draw();
      const before = document.body.innerHTML;
      for (const el of document.querySelectorAll("*")) fireEvent.animationEnd(el);
      expect(document.body.innerHTML).toBe(before);
    });

    it("changes nothing on focus or a mouse over a tab: only a pick does", () => {
      draw();
      fireEvent.focus(tab("Lighting"));
      fireEvent.pointerEnter(tab("Lighting"), { pointerType: "mouse" });
      expect(pressed()).toBe(buttons()[0]);
      expect(shown()).toHaveAttribute("data-panel", "cameras");
    });

    it("watches nothing: no observer, and nothing marked for one", () => {
      const { container } = draw();
      expect(browser.observers).toHaveLength(0);
      const stage = container.firstElementChild!;
      for (const name of ["data-entrance", "data-paused"]) expect(stage).not.toHaveAttribute(name);
      expect(document.querySelector(".timer, .rise, .run, .pause")).toBeNull();
    });

    it("draws the same under reduced motion: there is nothing to leave out", () => {
      const moving = draw().container.innerHTML;
      browser.reduced = true;
      expect(draw().container.innerHTML).toBe(moving);
    });

    it("still picks under reduced motion, and still tells a screen reader", () => {
      browser.reduced = true;
      draw();
      fireEvent.click(tab("Garage"));
      expect(shown()).toHaveAttribute("data-panel", "garage");
      expect(wire("middle")).toHaveAttribute("data-lit");
      expect(live()).toHaveTextContent("Garage: At the gate. When At the gate trigger.");
    });
  });
});
