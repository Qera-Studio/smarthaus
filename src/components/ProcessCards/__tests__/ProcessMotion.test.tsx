import { act, render } from "@testing-library/react";
import { StrictMode } from "react";

import { MOTION_THRESHOLD, ProcessMotion } from "../ProcessMotion";

/**
 * The drawings' start moves one attribute. What can fail quietly: a card that
 * never starts, one that starts as soon as a sliver shows, one that starts
 * over at the screen's edge, one that never plays again once it has left, and
 * any of it under reduced motion.
 */

let onSeen: IntersectionObserverCallback;
let options: IntersectionObserverInit | undefined;
const observed = new Set<Element>();
const disconnect = jest.fn();
let reduced = false;

beforeEach(() => {
  observed.clear();
  disconnect.mockClear();
  reduced = false;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({ matches: reduced && query.includes("reduce") }),
  });
  Object.defineProperty(window, "IntersectionObserver", {
    configurable: true,
    value: class {
      constructor(callback: IntersectionObserverCallback, init?: IntersectionObserverInit) {
        onSeen = callback;
        options = init;
      }
      observe = (el: Element) => observed.add(el);
      disconnect = disconnect;
    },
  });
});
afterEach(() => document.body.replaceChildren());

/** Cards marked data-motion, as ProcessCards renders them. */
function cards(count: number) {
  return Array.from({ length: count }, () => {
    const li = document.createElement("li");
    li.setAttribute("data-motion", "");
    document.body.append(li);
    return li;
  });
}

/**
 * As Chromium and WebKit report it: a box counts as intersecting once it
 * reaches the lowest threshold asked for, not once any of it shows. Asked for
 * a half alone, they called a card 40% on screen gone, and its drawing started
 * over at the screen's edge (found 2026-12-20).
 */
const seen = (target: Element, intersectionRatio: number) =>
  act(() => {
    const lowest = Math.min(...[options?.threshold ?? 0].flat());
    onSeen(
      [
        {
          target,
          intersectionRatio,
          isIntersecting: intersectionRatio > 0 && intersectionRatio >= lowest,
        } as unknown as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    );
  });

describe("ProcessMotion", () => {
  it("renders nothing", () => {
    const { container } = render(<ProcessMotion />);
    expect(container).toBeEmptyDOMElement();
  });

  it("watches every card marked data-motion, and nothing else", () => {
    const [a, b] = cards(2);
    const other = document.createElement("li");
    document.body.append(other);
    render(<ProcessMotion />);
    expect([...observed]).toEqual([a, b]);
  });

  it("asks to hear when half of a card is on screen, and when none of it is", () => {
    cards(1);
    render(<ProcessMotion />);
    expect(MOTION_THRESHOLD).toBe(0.5);
    expect(options).toEqual({ threshold: [0, MOTION_THRESHOLD] });
  });

  it("starts a card once half of it is on screen", () => {
    const [card] = cards(1);
    render(<ProcessMotion />);
    seen(card!, 0.5);
    expect(card).toHaveAttribute("data-motion", "in");
  });

  it("does not start a card while only a sliver of it shows", () => {
    const [card] = cards(1);
    render(<ProcessMotion />);
    seen(card!, 0.1);
    expect(card).toHaveAttribute("data-motion", "");
  });

  it("starts only the card that came on screen", () => {
    const [a, b] = cards(2);
    render(<ProcessMotion />);
    seen(a!, 0.8);
    expect(a).toHaveAttribute("data-motion", "in");
    expect(b).toHaveAttribute("data-motion", "");
  });

  it("leaves a started card alone while part of it is still on screen", () => {
    const [card] = cards(1);
    render(<ProcessMotion />);
    seen(card!, 0.9);
    seen(card!, 0.2);
    expect(card).toHaveAttribute("data-motion", "in");
  });

  it("readies a card again once it is wholly off screen, so it plays again on its return", () => {
    const [card] = cards(1);
    render(<ProcessMotion />);
    seen(card!, 0.9);
    seen(card!, 0);
    expect(card).toHaveAttribute("data-motion", "");
    seen(card!, 0.6);
    expect(card).toHaveAttribute("data-motion", "in");
  });

  it("never moves anything under reduced motion", () => {
    reduced = true;
    const [card] = cards(1);
    render(<ProcessMotion />);
    expect(observed.size).toBe(0);
    expect(card).toHaveAttribute("data-motion", "");
  });

  it("stops watching and stands every card still when it leaves", () => {
    const [card] = cards(1);
    const { unmount } = render(<ProcessMotion />);
    seen(card!, 1);
    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(card).toHaveAttribute("data-motion", "");
  });

  it("survives React's development double mount with one observer left watching", () => {
    const [card] = cards(1);
    render(
      <StrictMode>
        <ProcessMotion />
      </StrictMode>,
    );
    expect(disconnect).toHaveBeenCalledTimes(1);
    seen(card!, 1);
    expect(card).toHaveAttribute("data-motion", "in");
  });
});
