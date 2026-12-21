import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { stubBrowser, type FakeBrowser } from "../../../__tests__/helpers/browser";
import { SLIDE, TURN_MS, TurningPictures } from "../TurningPictures";

/**
 * The features' two pictures taking turns (Shivanshu, 2026-12-21): when a turn
 * comes, which picture it brings, and everything that must hold it back. jsdom
 * draws nothing, so the slide itself is measured in e2e/turning-pictures.spec.ts.
 */

let path = "/en/solutions/cameras";
jest.mock("next/navigation", () => ({ usePathname: () => path }));

/** What the browser says of a picture: loaded, and whether it can be read. */
let loaded = true;
let decode: jest.Mock<Promise<void>, []>;
const animate = jest.fn();
let hidden = false;
let browser: FakeBrowser;

const proto = HTMLImageElement.prototype;
const complete = Object.getOwnPropertyDescriptor(proto, "complete")!;

beforeEach(() => {
  jest.useFakeTimers();
  browser = stubBrowser();
  path = "/en/solutions/cameras";
  loaded = true;
  hidden = false;
  decode = jest.fn(() => Promise.resolve());
  animate.mockClear();
  Object.defineProperty(proto, "complete", { configurable: true, get: () => loaded });
  Object.assign(proto, { decode: () => decode(), animate });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
});

afterEach(() => {
  jest.useRealTimers();
  Object.defineProperty(proto, "complete", complete);
  Reflect.deleteProperty(proto, "decode");
  Reflect.deleteProperty(proto, "animate");
  Reflect.deleteProperty(document, "hidden");
});

/* eslint-disable @next/next/no-img-element -- plain pictures: next/image is SolutionPage's */
const PICTURES = (
  <div>
    <TurningPictures second={<img src="/b.jpg" alt="The second" />}>
      <img src="/a.jpg" alt="The first" data-top="" />
    </TurningPictures>
  </div>
);
/* eslint-enable @next/next/no-img-element */

const picture = (alt: string) => screen.getByAltText<HTMLImageElement>(alt);
/** The picture marked as the one on top, which has to be exactly one. */
const top = () => {
  const marked = document.querySelectorAll<HTMLImageElement>("img[data-top]");
  expect(marked).toHaveLength(1);
  return marked[0]!.alt;
};
const button = () => screen.getByRole("button");
/** Lets time pass, and the reading of a picture settle after it. */
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const onScreen = (isIntersecting = true) => act(() => browser.intersect({ isIntersecting }));

/** The island, on screen, as a visitor scrolled to it has it. */
function show() {
  const view = render(PICTURES);
  onScreen();
  return view;
}

describe("a turn", () => {
  it("comes every 5s, the slide inside it", async () => {
    show();
    expect(TURN_MS).toBe(5000);
    expect(SLIDE.duration).toBeLessThan(TURN_MS);
    await wait(TURN_MS - 1);
    expect(animate).not.toHaveBeenCalled();
    await wait(1);
    expect(animate).toHaveBeenCalledTimes(1);
    await wait(TURN_MS);
    expect(animate).toHaveBeenCalledTimes(2);
  });

  it("starts on the first picture, brings the second, and then the first again", async () => {
    show();
    expect(top()).toBe("The first");
    await wait(TURN_MS);
    expect(top()).toBe("The second");
    await wait(TURN_MS);
    expect(top()).toBe("The first");
    await wait(TURN_MS);
    expect(top()).toBe("The second");
  });

  it("puts the new picture on top before it starts to slide", async () => {
    const marks: string[] = [];
    animate.mockImplementation(() => marks.push(top()));
    show();
    await wait(TURN_MS * 2);
    expect(marks).toEqual(["The second", "The first"]);
    animate.mockReset();
  });

  it("slides only the picture coming in: the last stays put under it", async () => {
    show();
    await wait(TURN_MS);
    expect(animate.mock.contexts).toEqual([picture("The second")]);
    await wait(TURN_MS);
    expect(animate.mock.contexts).toEqual([picture("The second"), picture("The first")]);
  });

  // "New one comes from right to left, always": the one thing on the site
  // that moves sideways and does not turn over in Arabic.
  it.each(["/en/solutions/cameras", "/ar/solutions/cameras"])(
    "brings it from the right on %s, by translate alone",
    async (address) => {
      path = address;
      document.documentElement.dir = address.startsWith("/ar") ? "rtl" : "ltr";
      show();
      await wait(TURN_MS * 2);
      for (const [keyframes, timing] of animate.mock.calls) {
        expect(keyframes).toEqual({ translate: ["100% 0", "0 0"] });
        // Held at its end, or WebKit shows the start again for a frame.
        expect(timing).toEqual({ ...SLIDE, fill: "both" });
      }
      expect(animate).toHaveBeenCalledTimes(2);
      document.documentElement.removeAttribute("dir");
    },
  );

  it("announces nothing: no live region, and the button's words stay", async () => {
    const { container } = show();
    const words = button().getAttribute("aria-label");
    await wait(TURN_MS * 3);
    expect(container.querySelector("[aria-live], [role=status], [role=alert]")).toBeNull();
    expect(button()).toHaveAttribute("aria-label", words);
  });
});

describe("the curve", () => {
  const [x1, y1, x2, y2] = SLIDE.easing.match(/[\d.]+/g)!.map(Number) as [
    number,
    number,
    number,
    number,
  ];
  const bezier = (a: number, b: number, s: number) =>
    3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s ** 2 * b + s ** 3;
  /** How far the picture has come, 0 to 1, at a share of the time. */
  const at = (time: number) => {
    let [low, high] = [0, 1];
    for (let i = 0; i < 40; i += 1) {
      const middle = (low + high) / 2;
      if (bezier(x1, x2, middle) < time) low = middle;
      else high = middle;
    }
    return bezier(y1, y2, low);
  };

  it("is 80% of the way at 0.4s, the last 20% taking the other 1.1s", () => {
    expect(SLIDE.duration).toBe(1500);
    expect(at(400 / SLIDE.duration)).toBeCloseTo(0.8, 2);
    expect(at(1)).toBeCloseTo(1, 5);
  });

  it("does not jump: no frame at 60 a second moves it a twentieth of the way", () => {
    const count = (SLIDE.duration / 1000) * 60;
    const frames = Array.from({ length: count }, (_, i) => at((i + 1) / count) - at(i / count));
    expect(Math.max(...frames)).toBeLessThan(0.04);
    // Never past its place and back.
    expect(Math.min(...frames)).toBeGreaterThanOrEqual(0);
  });
});

describe("what holds a turn back", () => {
  it("a second picture still loading: no blank slides in, and it comes once it is there", async () => {
    loaded = false;
    show();
    await wait(TURN_MS * 3);
    expect(decode).not.toHaveBeenCalled();
    expect(top()).toBe("The first");
    loaded = true;
    await wait(TURN_MS);
    expect(top()).toBe("The second");
  });

  it("a picture still being read: it stays under until it is decoded", async () => {
    let read = () => {};
    decode.mockReturnValueOnce(new Promise<void>((resolve) => (read = resolve)));
    show();
    await wait(TURN_MS);
    expect(decode).toHaveBeenCalledTimes(1);
    expect(top()).toBe("The first");
    expect(animate).not.toHaveBeenCalled();
    await act(async () => read());
    expect(top()).toBe("The second");
  });

  it("a picture that cannot be read: the one on top stays, and the next turn asks again", async () => {
    decode.mockRejectedValueOnce(new DOMException("changed size", "EncodingError"));
    show();
    await wait(TURN_MS);
    expect(top()).toBe("The first");
    expect(animate).not.toHaveBeenCalled();
    await wait(TURN_MS);
    expect(top()).toBe("The second");
  });

  it("a picture that never loads: the first stands alone for good, with no error thrown", async () => {
    // A broken picture is "complete" to the browser; reading it is what fails.
    decode.mockRejectedValue(new DOMException("broken", "EncodingError"));
    show();
    await wait(TURN_MS * 6);
    expect(decode).toHaveBeenCalledTimes(6);
    expect(top()).toBe("The first");
    expect(animate).not.toHaveBeenCalled();
  });

  it("being off screen: nothing before it arrives, and a whole turn once it does", async () => {
    render(PICTURES);
    await wait(TURN_MS * 3);
    expect(animate).not.toHaveBeenCalled();
    onScreen();
    await wait(TURN_MS - 1);
    expect(animate).not.toHaveBeenCalled();
    await wait(1);
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it("leaving the screen, for as long as it is away", async () => {
    show();
    await wait(TURN_MS);
    onScreen(false);
    await wait(TURN_MS * 5);
    expect(animate).toHaveBeenCalledTimes(1);
    onScreen();
    await wait(TURN_MS);
    expect(animate).toHaveBeenCalledTimes(2);
  });

  it("keeps one clock when the browser reports it on screen twice", async () => {
    show();
    onScreen();
    onScreen();
    await wait(TURN_MS);
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it("a hidden tab, and goes on once it is seen", async () => {
    show();
    hidden = true;
    await wait(TURN_MS * 4);
    expect(decode).not.toHaveBeenCalled();
    expect(top()).toBe("The first");
    hidden = false;
    await wait(TURN_MS);
    expect(top()).toBe("The second");
  });

  it("leaving the page: no clock and no observer is left behind", async () => {
    const { unmount } = show();
    unmount();
    expect(browser.observers.every((observer) => observer.disconnected)).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("the button (WCAG 2.2.2)", () => {
  it.each([
    ["/en/solutions/cameras", "Stop the pictures changing", "Let the pictures change"],
    ["/ar/solutions/cameras", "أوقف تبدّل الصور", "دع الصور تتبدّل"],
  ])("says what a press does, on %s", (address, stop, start) => {
    path = address;
    show();
    expect(button()).toHaveAccessibleName(stop);
    fireEvent.click(button());
    expect(button()).toHaveAccessibleName(start);
    fireEvent.click(button());
    expect(button()).toHaveAccessibleName(stop);
  });

  it("stops the turns where they are, and starts them again a whole turn later", async () => {
    show();
    await wait(TURN_MS);
    fireEvent.click(button());
    await wait(TURN_MS * 5);
    expect(top()).toBe("The second");
    expect(animate).toHaveBeenCalledTimes(1);
    fireEvent.click(button());
    onScreen();
    await wait(TURN_MS - 1);
    expect(animate).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(top()).toBe("The first");
  });

  it("stays stopped when the pictures leave the screen and come back", async () => {
    show();
    fireEvent.click(button());
    onScreen(false);
    onScreen();
    await wait(TURN_MS * 3);
    expect(animate).not.toHaveBeenCalled();
  });

  it("lies beside the pictures, not round them, so each keeps its own words", () => {
    show();
    expect(button()).toBeEmptyDOMElement();
    expect(screen.getAllByRole("img").map((img) => img.getAttribute("alt"))).toEqual([
      "The first",
      "The second",
    ]);
    // It is no form's submit.
    expect(button()).toHaveAttribute("type", "button");
  });
});

describe("the first picture alone", () => {
  it("is what the server sends, for a visitor without JavaScript", () => {
    const html = renderToString(PICTURES);
    expect(html).toContain("The first");
    expect(html).not.toContain("The second");
    expect(html).not.toContain("<button");
  });

  it("is what reduced motion has, still and with no button", async () => {
    browser.reduced = true;
    show();
    await wait(TURN_MS * 3);
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(picture("The first")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(animate).not.toHaveBeenCalled();
    expect(browser.observers).toHaveLength(0);
  });

  it("follows the setting while the page is open, both ways", async () => {
    let still = false;
    const heard = new Set<() => void>();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: () => ({
        get matches() {
          return still;
        },
        addEventListener: (_: string, listener: () => void) => heard.add(listener),
        removeEventListener: (_: string, listener: () => void) => heard.delete(listener),
      }),
    });
    const change = (to: boolean) =>
      act(() => {
        still = to;
        heard.forEach((listener) => listener());
      });

    const { unmount } = show();
    await wait(TURN_MS);
    expect(top()).toBe("The second");
    change(true);
    expect(screen.getAllByRole("img")).toEqual([picture("The first")]);
    await wait(TURN_MS * 2);
    expect(animate).toHaveBeenCalledTimes(1);
    change(false);
    onScreen();
    await wait(TURN_MS);
    expect(animate).toHaveBeenCalledTimes(2);
    unmount();
    expect(heard.size).toBe(0);
  });
});
