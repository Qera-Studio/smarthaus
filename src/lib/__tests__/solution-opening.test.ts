import { FROM_CARD, LEAVING, OPENING, openPressed } from "../solution-opening";
import { noteOpening, openedWith, pressPicture, SOLUTION_PICTURE_NAME } from "../solution-picture";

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
