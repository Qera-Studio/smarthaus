import { getImageProps } from "next/image";

import {
  FROM_CARD,
  LEAVING,
  OPENING,
  openPressed,
  warmPicture,
  warmPressed,
} from "../solution-opening";
import {
  noteOpening,
  openedWith,
  pressPicture,
  SOLUTION_PICTURE_NAME,
  solutionPictureProps,
} from "../solution-picture";

/**
 * A card's picture opening its solution's page and staying as the page's
 * (Shivanshu, 2026-12-21). The menu's way in is SolutionsMenu.test.tsx's.
 */

const PATH = "/solutions/cameras";
const PICTURE = { src: "/hero/a.jpg", width: 1600, height: 2000, alt: "A camera" };
const html = document.documentElement;
const push = jest.fn();
let reduced: boolean;
let update: () => Promise<void>;
let finish: () => void;

beforeEach(() => {
  push.mockReset();
  reduced = false;
  window.matchMedia = (() => ({ matches: reduced })) as unknown as typeof window.matchMedia;
  HTMLImageElement.prototype.decode = () => Promise.resolve();
  document.startViewTransition = jest.fn((run: () => Promise<void>) => {
    update = run;
    return { finished: new Promise<void>((resolve) => (finish = resolve)) };
  }) as unknown as typeof document.startViewTransition;
  document.body.innerHTML = `<ul><li><div id="frame"><img alt="A camera" width="1600" height="2000"
    src="/_next/image?url=%2Fhero%2Fa.jpg&w=640&q=75"></div>
    <a href="${PATH}"><span>View cameras</span></a></li><li><a href="/visit">Visit</a></li></ul>`;
});

afterEach(() => {
  noteOpening("/elsewhere", "push");
  noteOpening(PATH, "push");
  html.removeAttribute(LEAVING);
  html.removeAttribute(OPENING);
  Reflect.deleteProperty(document, "startViewTransition");
});

function press(selector: string, init: MouseEventInit = {}) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
  const listen = (heard: MouseEvent) => openPressed(heard, push);
  document.body.addEventListener("click", listen, { capture: true, once: true });
  document.querySelector(selector)!.dispatchEvent(event);
  return event;
}

describe("a press on a card's link", () => {
  it("grows the card's picture into the page, and leaves nothing behind", async () => {
    const frame = document.getElementById("frame")!;
    expect(press("li span").defaultPrevented).toBe(true);
    expect(frame.style.viewTransitionName).toBe(SOLUTION_PICTURE_NAME);
    expect(html.getAttribute(LEAVING)).toBe(FROM_CARD);
    push.mockImplementation(() =>
      document.body.insertAdjacentHTML(
        "beforeend",
        `<div data-solution-picture="cameras"><img alt=""></div>`,
      ),
    );
    await update();
    expect(push).toHaveBeenCalledWith(PATH);
    expect(html.hasAttribute(LEAVING)).toBe(false);
    expect(html.getAttribute(OPENING)).toBe(FROM_CARD);
    finish();
    await new Promise((resolve) => setTimeout(resolve));
    expect(html.hasAttribute(OPENING)).toBe(false);
    for (const element of document.querySelectorAll<HTMLElement>("#frame, [data-solution-picture]"))
      expect(element.style.viewTransitionName ?? "").toBe("");
  });

  it("gives the page the card's own file, size and alt", () => {
    press("li span");
    noteOpening(PATH, "push");
    expect(openedWith(PATH)).toEqual(PICTURE);
  });

  it("under reduced motion leaves the link alone, to the same picture", () => {
    reduced = true;
    expect(press("li span").defaultPrevented).toBe(false);
    expect(document.startViewTransition).not.toHaveBeenCalled();
    noteOpening(PATH, "push");
    expect(openedWith(PATH)).toEqual(PICTURE);
  });

  it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }])(
    "leaves a new tab to the browser: %j",
    (init) => {
      expect(press("li span", init).defaultPrevented).toBe(false);
      noteOpening(PATH, "push");
      expect(openedWith(PATH)).toBeUndefined();
    },
  );

  it("leaves a link to any other page alone", () => {
    expect(press('a[href="/visit"]').defaultPrevented).toBe(false);
    expect(document.startViewTransition).not.toHaveBeenCalled();
  });
});

describe("which picture a page keeps", () => {
  beforeEach(() => {
    pressPicture(PATH, PICTURE);
    noteOpening(PATH, "push");
  });

  it("keeps it back and forward", () => {
    noteOpening("/", "traverse");
    noteOpening(PATH, "traverse");
    expect(openedWith(PATH)).toEqual(PICTURE);
  });

  it("gives way to the menu's when reached any other way", () => {
    noteOpening(PATH, "push");
    expect(openedWith(PATH)).toBeUndefined();
  });

  it("belongs to the page pressed alone", () => {
    pressPicture(PATH, PICTURE);
    noteOpening("/solutions/audio", "push");
    expect(openedWith("/solutions/audio")).toBeUndefined();
  });
});

// Reaching a link sends for its page's picture. By an image and never a preload
// link: Chrome wrote a warning for each one a visitor did not click, and on
// Linux it takes the mouse to be at the screen's corner, so scrolling past the
// hero strip was enough (2026-12-21).
describe("the warm-up", () => {
  /** What each new image was given, in the order it was given it. */
  let made: [string, unknown][][];
  const RealImage = window.Image;
  beforeEach(() => {
    made = [];
    window.Image = function () {
      const given: [string, unknown][] = [];
      made.push(given);
      return new Proxy({}, { set: (_, key, value) => given.push([String(key), value]) > 0 });
    } as unknown as typeof Image;
  });
  afterEach(() => {
    window.Image = RealImage;
  });
  /** A picture no other test has warmed, since each is sent for once. */
  const fresh = (name: string) => ({ ...PICTURE, src: `/hero/${name}.jpg` });

  it("asks for the page's own files at the page's own sizes, the src last", () => {
    warmPicture(fresh("sizes"));
    const { props } = getImageProps(solutionPictureProps(fresh("sizes")));
    expect(made).toEqual([
      [
        ["sizes", props.sizes],
        ["srcset", props.srcSet],
        ["src", props.src],
      ],
    ]);
  });

  it("sends for each file once, however often its link is reached", () => {
    for (let i = 0; i < 3; i += 1) warmPicture(fresh("once"));
    warmPicture(fresh("another"));
    expect(made).toHaveLength(2);
  });

  it("puts nothing in the page's head", () => {
    const before = document.head.innerHTML;
    warmPicture(fresh("head"));
    expect(document.head.innerHTML).toBe(before);
  });

  it("asks for nothing without a picture", () => {
    warmPicture({ ...PICTURE, src: "" });
    expect(made).toEqual([]);
  });

  it("warms the picture of the card an event is on, and nothing off a card", () => {
    const image = document.querySelector("img")!;
    image.src = "/_next/image?url=%2Fhero%2Fcard.jpg&w=384&q=75";
    const reach = (selector: string) => {
      const el = document.querySelector(selector)!;
      el.addEventListener("pointerover", warmPressed, { once: true });
      el.dispatchEvent(new Event("pointerover"));
    };
    reach('a[href="/visit"]');
    expect(made).toEqual([]);
    reach("li span");
    expect(made).toHaveLength(1);
    expect(decodeURIComponent(String(Object.fromEntries(made[0]!).src))).toContain(
      "/hero/card.jpg",
    );
  });
});
