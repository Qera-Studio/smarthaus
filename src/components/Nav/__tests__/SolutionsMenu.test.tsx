import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";
import { solutionLinks } from "../Nav";
import { LEAVING, OPENING, OPENING_WAIT_MS } from "../../../lib/solution-opening";
import { SWIPE_MIN_PX, SolutionsMenu } from "../SolutionsMenu";

const mockWarm = jest.fn();
jest.mock("../../../lib/solution-opening", () => ({
  ...jest.requireActual<typeof import("../../../lib/solution-opening")>(
    "../../../lib/solution-opening",
  ),
  warmPicture: (picture: unknown) => mockWarm(picture),
}));

const mockPush = jest.fn();
let mockPathname = "/";
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => mockPathname,
}));

const SOLUTIONS_MENU_ITEMS = SITE_SETTINGS.solutionsMenu.items;
const MENU = solutionLinks(SITE_SETTINGS.solutionsMenu);

// jsdom runs no CSS: what is asserted is the state the stylesheet reads, data-shown.

// jsdom has no PointerEvent; without one fireEvent drops clientX and pointerType.
class FakePointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "";
  }
}

beforeAll(() => {
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: FakePointerEvent });
});

const CLASSES = {
  root: "root",
  list: "list",
  item: "item",
  link: "link",
  media: "media",
  image: "image",
};

function setup({ swipe = false, menu = MENU } = {}) {
  const utils = render(<SolutionsMenu menu={menu} classes={CLASSES} sizes="21rem" swipe={swipe} />);
  const root = utils.container.firstElementChild as HTMLElement;
  const media = root.querySelector<HTMLElement>("[data-solutions-media]")!;
  return {
    ...utils,
    root,
    media,
    links: within(root.querySelector("ul")!).getAllByRole("link"),
    images: Array.from(media.querySelectorAll("img")),
  };
}

const activeLink = (links: HTMLElement[]) => links.findIndex((l) => l.hasAttribute("data-shown"));
const activeImage = (images: HTMLElement[]) =>
  images.findIndex((i) => i.hasAttribute("data-shown"));

/** A finger pressed at `from` and lifted at `to`, across the picture. */
function swipe(media: HTMLElement, from: number, to: number) {
  fireEvent.pointerDown(media, { pointerType: "touch", clientX: from });
  fireEvent.pointerUp(media, { pointerType: "touch", clientX: to });
}

// Whether a handler cancelled the click. Cancelled last on the window either way, or jsdom's
// "not implemented" for following the link lands in whichever test is running then.
function click(target: Element, init: MouseEventInit = {}) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  let prevented = false;
  const last = (e: Event) => {
    prevented = e.defaultPrevented;
    e.preventDefault();
  };
  window.addEventListener("click", last);
  act(() => {
    target.dispatchEvent(event);
  });
  window.removeEventListener("click", last);
  return prevented;
}

describe("SolutionsMenu", () => {
  describe("the list", () => {
    afterEach(() => {
      mockPathname = "/";
    });

    it("marks the solution whose page is open, and only it", () => {
      mockPathname = "/solutions/cameras";
      const { links } = setup();
      const marked = links.filter((link) => link.getAttribute("aria-current") === "page");
      expect(marked.map((link) => link.getAttribute("href"))).toEqual(["/solutions/cameras"]);
    });

    it("marks nothing elsewhere", () => {
      mockPathname = "/pricing";
      const { links } = setup();
      expect(links.some((link) => link.hasAttribute("aria-current"))).toBe(false);
    });

    it("names the eight solutions, in order", () => {
      const { links } = setup();
      expect(links.map((link) => link.textContent)).toEqual(
        SOLUTIONS_MENU_ITEMS.map((item) => item.label),
      );
    });

    // Shivanshu, 2026-11-15: every solution in the menu has a page.
    it("has a page for every solution", () => {
      const { links } = setup();
      expect(links.map((link) => link.getAttribute("href"))).toEqual(
        SOLUTIONS_MENU_ITEMS.map(({ id }) => `/solutions/${id}`),
      );
    });

    it("is a real list, one item per solution", () => {
      const { root } = setup();
      expect(within(root).getAllByRole("listitem")).toHaveLength(8);
    });

    it("leaves the stagger's index to the stylesheet, with no style attribute", () => {
      // The strict CSP twin reports every style attribute in the server HTML;
      // each item's place comes from :nth-child (menu-styles.test.ts).
      const { root } = setup();
      for (const item of within(root).getAllByRole("listitem")) {
        expect(item).not.toHaveAttribute("style");
      }
    });

    it("wears the classes it is given", () => {
      const { root, links, media, images } = setup();
      expect(root).toHaveClass("root");
      expect(root.querySelector("ul")).toHaveClass("list");
      expect(root.querySelector("li")).toHaveClass("item");
      for (const link of links) expect(link).toHaveClass("link");
      expect(media).toHaveClass("media");
      for (const image of images) expect(image).toHaveClass("image");
    });
  });

  describe("the solution in hand", () => {
    it("starts on the first", () => {
      const { links, images } = setup();
      expect(activeLink(links)).toBe(0);
      expect(activeImage(images)).toBe(0);
    });

    it("is only ever one", () => {
      const { links, images } = setup();
      fireEvent.pointerEnter(links[3]!, { pointerType: "mouse" });
      expect(links.filter((l) => l.hasAttribute("data-shown"))).toHaveLength(1);
      expect(images.filter((i) => i.hasAttribute("data-shown"))).toHaveLength(1);
    });

    it("follows the mouse, picture and highlight together", () => {
      const { links, images } = setup();
      fireEvent.pointerEnter(links[4]!, { pointerType: "mouse" });
      expect(activeLink(links)).toBe(4);
      expect(activeImage(images)).toBe(4);
    });

    it.each([
      ["follows a pen too", 2, "pen", 2],
      ["ignores a finger, which has no hover", 5, "touch", 0],
    ])("%s", (_name, index, pointerType, shown) => {
      const { links } = setup();
      fireEvent.pointerEnter(links[index]!, { pointerType });
      expect(activeLink(links)).toBe(shown);
    });

    it("stays where it is when the mouse leaves", () => {
      const { links } = setup();
      fireEvent.pointerEnter(links[6]!, { pointerType: "mouse" });
      fireEvent.pointerLeave(links[6]!, { pointerType: "mouse" });
      expect(activeLink(links)).toBe(6);
    });

    it("follows keyboard focus", () => {
      const { links, images } = setup();
      act(() => links[7]!.focus());
      expect(activeLink(links)).toBe(7);
      expect(activeImage(images)).toBe(7);
    });
  });

  describe("the picture", () => {
    it("has one image per solution, each with its own alt", () => {
      const { images } = setup();
      expect(images).toHaveLength(8);
      images.forEach((image, index) => {
        expect(SOLUTIONS_MENU_ITEMS[index]!.image.alt).toMatch(/\w{3}/);
        expect(image).toHaveAttribute("alt", SOLUTIONS_MENU_ITEMS[index]!.image.alt);
      });
    });

    it("draws each solution's own file from public/hero/navBar", () => {
      const { images } = setup();
      images.forEach((image, index) =>
        expect(decodeURIComponent(image.getAttribute("src")!)).toContain(
          SOLUTIONS_MENU_ITEMS[index]!.image.src,
        ),
      );
    });

    it("fills its box at the size it is told", () => {
      const { images } = setup();
      for (const image of images) expect(image).toHaveAttribute("sizes", "21rem");
    });

    it("is a link to the solution showing, for a pointer, out of the tab order and hidden from AT", () => {
      const { media, links } = setup();
      expect(media.tagName).toBe("A");
      expect(media).toHaveAttribute("href", "/solutions/cameras");
      fireEvent.pointerEnter(links[1]!, { pointerType: "mouse" });
      expect(media).toHaveAttribute("href", "/solutions/lighting");
      expect(media).toHaveAttribute("tabindex", "-1");
      expect(media).toHaveAttribute("aria-hidden", "true");
      expect(screen.getAllByRole("link")).toHaveLength(8);
    });

    it("cannot be dragged off as an image", () => {
      const { images } = setup();
      for (const image of images) expect(image).toHaveAttribute("draggable", "false");
    });
  });

  describe("swiped, on a phone", () => {
    it.each([
      ["left moves to the next solution", 200 - SWIPE_MIN_PX, 1],
      ["ignores a movement shorter than SWIPE_MIN_PX", 200 - SWIPE_MIN_PX + 1, 0],
    ])("%s", (_name, to, shown) => {
      const { media, links } = setup({ swipe: true });
      swipe(media, 200, to);
      expect(activeLink(links)).toBe(shown);
    });

    it("right moves to the previous one, wrapping from the first to the last", () => {
      const { media, links, images } = setup({ swipe: true });
      swipe(media, 100, 100 + SWIPE_MIN_PX);
      expect(activeLink(links)).toBe(7);
      expect(activeImage(images)).toBe(7);
    });

    it("wraps from the last to the first", () => {
      const { media, links } = setup({ swipe: true });
      act(() => links[7]!.focus());
      swipe(media, 300, 100);
      expect(activeLink(links)).toBe(0);
    });

    it("steps one solution per swipe, however long the swipe", () => {
      const { media, links } = setup({ swipe: true });
      swipe(media, 380, 0);
      expect(activeLink(links)).toBe(1);
      swipe(media, 380, 0);
      expect(activeLink(links)).toBe(2);
    });

    it("ignores a lift with no press before it", () => {
      const { media, links } = setup({ swipe: true });
      fireEvent.pointerUp(media, { pointerType: "touch", clientX: 0 });
      expect(activeLink(links)).toBe(0);
    });

    it("ignores a press the browser took over for scrolling", () => {
      const { media, links } = setup({ swipe: true });
      fireEvent.pointerDown(media, { pointerType: "touch", clientX: 300 });
      fireEvent.pointerCancel(media, { pointerType: "touch" });
      fireEvent.pointerUp(media, { pointerType: "touch", clientX: 0 });
      expect(activeLink(links)).toBe(0);
    });

    it("does not open the solution when the swipe ends in a click", () => {
      const { media } = setup({ swipe: true });
      swipe(media, 300, 100);
      expect(click(media)).toBe(true);
    });

    it("opens it on a plain tap", () => {
      const { media } = setup({ swipe: true });
      swipe(media, 200, 205);
      expect(click(media)).toBe(false);
    });

    it("opens it on the next tap after a swipe", () => {
      const { media } = setup({ swipe: true });
      swipe(media, 300, 100);
      click(media);
      swipe(media, 200, 200);
      expect(click(media)).toBe(false);
    });

    it("keeps the browser's own image drag from taking the gesture", () => {
      const { media } = setup({ swipe: true });
      const drag = new Event("dragstart", { bubbles: true, cancelable: true });
      media.dispatchEvent(drag);
      expect(drag.defaultPrevented).toBe(true);
    });
  });

  describe("without swipe, on the desktop panel", () => {
    it("a swipe does nothing", () => {
      const { media, links } = setup();
      swipe(media, 300, 100);
      expect(activeLink(links)).toBe(0);
    });

    it("a click on the picture always opens it", () => {
      const { media } = setup();
      swipe(media, 300, 100);
      expect(click(media)).toBe(false);
    });
  });
});

// jsdom has no view transitions: the stand-in runs the update after the old screen is taken,
// as the browser does. e2e/solutions.spec.ts runs the real thing.
describe("the opening", () => {
  type Run = {
    ran: Promise<void>;
    finish: () => void;
    nameAtStart: string;
    /** The marks on <html> as the old screen is taken. */
    leavingAtStart: boolean;
    openingAtStart: boolean;
  };
  let runs: Run[];
  let reduced: boolean;

  const pictureOf = (images: HTMLElement[], index: number) => images[index]!;

  /** The page the router would render: its picture and its copy. */
  function addPage(slug = "cameras", copy = '<div data-solution-copy=""></div>') {
    const page = document.createElement("div");
    page.dataset.testPage = "";
    page.innerHTML = `<div data-solution-picture="${slug}"><img alt=""></div>${copy}`;
    document.body.append(page);
  }
  const arriveOnPush = (slug?: string, copy?: string) =>
    mockPush.mockImplementation(() => addPage(slug, copy));

  const pagePicture = () => document.querySelector<HTMLElement>("[data-solution-picture]");
  const pageCopy = () => document.querySelector<HTMLElement>("[data-solution-copy]");

  beforeEach(() => {
    runs = [];
    reduced = false;
    mockPush.mockReset();
    mockPathname = "/";
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: jest.fn((update: () => Promise<void>) => {
        // The browser takes the old screen first, then runs the update.
        const nameAtStart =
          document.querySelector<HTMLElement>(
            "[data-solutions-media] img[style*='view-transition-name']",
          )?.style.viewTransitionName ?? "";
        const html = document.documentElement;
        const leavingAtStart = html.hasAttribute(LEAVING);
        const openingAtStart = html.hasAttribute(OPENING);
        let finish!: () => void;
        const finished = new Promise<void>((resolve) => (finish = resolve));
        const ran = Promise.resolve().then(update);
        runs.push({ ran, finish, nameAtStart, leavingAtStart, openingAtStart });
        return { finished, ready: Promise.resolve(), updateCallbackDone: ran, skipTransition() {} };
      }),
    });
    window.matchMedia = ((query: string) => ({
      matches: query.includes("reduce") ? reduced : false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    // On screen: jsdom lays nothing out, so every element has no boxes.
    jest.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    Object.defineProperty(HTMLImageElement.prototype, "decode", {
      configurable: true,
      value: jest.fn(() => Promise.resolve()),
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(document, "startViewTransition");
    Reflect.deleteProperty(window, "matchMedia");
    Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
    jest.restoreAllMocks();
    jest.useRealTimers();
    document.querySelectorAll("[data-test-page]").forEach((node) => node.remove());
    document.documentElement.removeAttribute(OPENING);
    document.documentElement.removeAttribute(LEAVING);
  });

  /** Runs the update and lets the page's picture decode. */
  async function update(run = runs[0]!) {
    await act(async () => {
      await run.ran;
    });
  }

  /** A click on the first solution, whose page the router renders. */
  function open() {
    arriveOnPush();
    const view = setup();
    click(view.links[0]!);
    return view;
  }

  async function finish(run = runs[0]!) {
    run.finish();
    await act(async () => {
      await Promise.resolve();
    });
  }

  it("opens a solution with a page in one view transition, and cancels the plain navigation", () => {
    arriveOnPush();
    const { links } = setup();
    expect(click(links[0]!)).toBe(true);
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
  });

  it("names the menu's picture before the old screen is taken", () => {
    open();
    expect(runs[0]!.nameAtStart).toBe("solution-picture");
  });

  it("shows the picture as it is, whatever its fade was doing", () => {
    const { images } = open();
    expect(pictureOf(images, 0).style.opacity).toBe("1");
    expect(pictureOf(images, 0).style.transition).toBe("none");
  });

  it("navigates inside the transition, to the solution's page", async () => {
    open();
    expect(mockPush).not.toHaveBeenCalled();
    await update();
    expect(mockPush).toHaveBeenCalledWith("/solutions/cameras");
  });

  it("hands the name from the menu's picture to the page's, with the copy's", async () => {
    const { images } = open();
    await update();
    expect(pictureOf(images, 0).style.viewTransitionName).toBe("");
    expect(pagePicture()!.style.viewTransitionName).toBe("solution-picture");
    expect(pageCopy()!.style.viewTransitionName).toBe("solution-copy");
  });

  it("waits for the page's picture to decode before the new screen is taken", async () => {
    open();
    await update();
    expect(HTMLImageElement.prototype.decode).toHaveBeenCalledTimes(1);
  });

  it("marks the document while it runs, for the stylesheet, and only then", async () => {
    open();
    // Not on the old screen: the panel must still be in its snapshot.
    expect(document.documentElement.hasAttribute(OPENING)).toBe(false);
    await update();
    expect(document.documentElement.hasAttribute(OPENING)).toBe(true);
    await finish();
    expect(document.documentElement.hasAttribute(OPENING)).toBe(false);
  });

  // Shivanshu, 2026-11-15: the page opened from stays under the picture, so
  // the old bar and its open panel must leave it, as their own layer.
  it("marks the old screen as leaving as it is taken, and the new screen not", async () => {
    open();
    expect(LEAVING).toBe("data-solution-leaving");
    expect(runs[0]!.leavingAtStart).toBe(true);
    // Not the opening's mark, which would collapse the panel the picture is in.
    expect(runs[0]!.openingAtStart).toBe(false);
    await update();
    expect(document.documentElement.hasAttribute(LEAVING)).toBe(false);
    await finish();
    expect(document.documentElement.hasAttribute(LEAVING)).toBe(false);
  });

  it("never marks a plain navigation as leaving", () => {
    reduced = true;
    open();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.hasAttribute(LEAVING)).toBe(false);
  });

  it("leaves no name and no style behind once it ends", async () => {
    const { images } = open();
    await update();
    await finish();
    const picture = pictureOf(images, 0);
    expect(picture.style.viewTransitionName).toBe("");
    expect(picture.style.opacity).toBe("");
    expect(picture.style.transition).toBe("");
    expect(pagePicture()!.style.viewTransitionName).toBe("");
    expect(pageCopy()!.style.viewTransitionName).toBe("");
  });

  it("shows the clicked solution, even one a finger never hovered", async () => {
    arriveOnPush();
    const { links, images } = setup();
    fireEvent.pointerEnter(links[3]!, { pointerType: "mouse" });
    click(links[0]!);
    expect(activeLink(links)).toBe(0);
    expect(activeImage(images)).toBe(0);
  });

  it("opens the solution showing from its picture too", async () => {
    arriveOnPush();
    const { media } = setup();
    expect(click(media)).toBe(true);
    await update();
    expect(mockPush).toHaveBeenCalledWith("/solutions/cameras");
  });

  it("names the page's copy only if there is one", async () => {
    arriveOnPush("cameras", "");
    const { links } = setup();
    click(links[0]!);
    await update();
    expect(pagePicture()!.style.viewTransitionName).toBe("solution-picture");
    expect(pageCopy()).toBeNull();
  });

  it("finds a page that is already in the document", async () => {
    addPage("cameras", "");
    const { links } = setup();
    click(links[0]!);
    await update();
    expect(pagePicture()!.style.viewTransitionName).toBe("solution-picture");
  });

  it("ignores another solution's picture", async () => {
    arriveOnPush("lighting");
    const { links } = setup();
    jest.useFakeTimers();
    click(links[0]!);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(OPENING_WAIT_MS);
      await runs[0]!.ran;
    });
    expect(pagePicture()!.style.viewTransitionName).toBe("");
  });

  describe("lets a slow page arrive without it", () => {
    it("gives up after OPENING_WAIT_MS, naming nothing", async () => {
      jest.useFakeTimers();
      const { links } = setup();
      click(links[0]!);
      let done = false;
      void runs[0]!.ran.then(() => (done = true));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(OPENING_WAIT_MS - 1);
      });
      expect(done).toBe(false);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1);
        await runs[0]!.ran;
      });
      expect(done).toBe(true);
    });

    it("does not name a picture that decodes after the wait", async () => {
      let decoded!: () => void;
      Object.defineProperty(HTMLImageElement.prototype, "decode", {
        configurable: true,
        value: () => new Promise<void>((resolve) => (decoded = resolve)),
      });
      arriveOnPush();
      jest.useFakeTimers();
      const { links } = setup();
      click(links[0]!);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(OPENING_WAIT_MS);
        await runs[0]!.ran;
      });
      await act(async () => {
        decoded();
        await Promise.resolve();
      });
      expect(pagePicture()!.style.viewTransitionName).toBe("");
      expect(pageCopy()!.style.viewTransitionName).toBe("");
    });

    it("names a picture that fails to decode, rather than holding the screen", async () => {
      Object.defineProperty(HTMLImageElement.prototype, "decode", {
        configurable: true,
        value: () => Promise.reject(new Error("EncodingError")),
      });
      open();
      await update();
      expect(pagePicture()!.style.viewTransitionName).toBe("solution-picture");
    });
  });

  describe("is a plain link instead", () => {
    it("without view transitions in the browser", () => {
      Reflect.deleteProperty(document, "startViewTransition");
      const { links } = setup();
      expect(click(links[0]!)).toBe(false);
    });

    it("under reduced motion", () => {
      reduced = true;
      const { links } = setup();
      expect(click(links[0]!)).toBe(false);
      expect(document.startViewTransition).not.toHaveBeenCalled();
    });

    it.each([["metaKey"], ["ctrlKey"], ["shiftKey"], ["altKey"]])(
      "for a click with %s, which the browser opens elsewhere",
      (key) => {
        const { links } = setup();
        expect(click(links[0]!, { [key]: true })).toBe(false);
        expect(document.startViewTransition).not.toHaveBeenCalled();
      },
    );

    it("for a middle click", () => {
      const { links } = setup();
      expect(click(links[0]!, { button: 1 })).toBe(false);
    });

    it("on the solution's own page", () => {
      mockPathname = "/solutions/cameras";
      const { links } = setup();
      expect(click(links[0]!)).toBe(false);
    });

    it("from a copy of the menu that is not on screen", () => {
      jest.spyOn(Element.prototype, "getClientRects").mockReturnValue([] as unknown as DOMRectList);
      const { links } = setup();
      expect(click(links[0]!)).toBe(false);
    });

    it("never for the click a swipe ends in", () => {
      const { media } = setup({ swipe: true });
      swipe(media, 300, 100);
      expect(click(media)).toBe(true);
      expect(document.startViewTransition).not.toHaveBeenCalled();
    });
  });

  it("opens from the phone's picture on a plain tap", async () => {
    arriveOnPush();
    const { media } = setup({ swipe: true });
    swipe(media, 200, 205);
    expect(click(media)).toBe(true);
    await update();
    expect(mockPush).toHaveBeenCalledWith("/solutions/cameras");
  });
});

// Reaching a solution's link warms its page's picture; what is sent, and once, is
// solution-opening.test.ts's.
describe("the warm-up", () => {
  beforeEach(() => mockWarm.mockReset());

  it("warms a solution's own picture when the mouse reaches its link", () => {
    const { links } = setup();
    fireEvent.pointerEnter(links[0]!, { pointerType: "mouse" });
    expect(mockWarm.mock.calls).toEqual([[SOLUTIONS_MENU_ITEMS[0]!.image]]);
  });

  it("warms each solution's own picture, every one of them a page", () => {
    const { links } = setup();
    links.forEach((link) => fireEvent.pointerEnter(link, { pointerType: "mouse" }));
    expect(mockWarm.mock.calls).toEqual(SOLUTIONS_MENU_ITEMS.map(({ image }) => [image]));
  });

  it("warms on keyboard focus", () => {
    const { links } = setup();
    act(() => links[0]!.focus());
    expect(mockWarm).toHaveBeenCalledTimes(1);
  });

  it("warms as a finger lands, which has no hover", () => {
    const { links } = setup();
    fireEvent.pointerDown(links[0]!, { pointerType: "touch" });
    expect(mockWarm).toHaveBeenCalledTimes(1);
  });

  it("warms nothing as a mouse button goes down: the hover already did", () => {
    const { links } = setup();
    fireEvent.pointerDown(links[0]!, { pointerType: "mouse" });
    expect(mockWarm).not.toHaveBeenCalled();
  });

  it("warms a solution a swipe brings up", () => {
    const { media, links } = setup({ swipe: true });
    act(() => links[1]!.focus());
    mockWarm.mockClear();
    swipe(media, 100, 100 + SWIPE_MIN_PX);
    expect(activeLink(links)).toBe(0);
    expect(mockWarm).toHaveBeenCalledTimes(1);
  });
});

describe("SolutionsMenu swiped in Arabic", () => {
  // The menu runs right to left, so the next solution comes from the left.
  beforeEach(() => document.documentElement.setAttribute("dir", "rtl"));
  afterEach(() => document.documentElement.removeAttribute("dir"));

  it("right moves to the next solution", () => {
    const { media, links } = setup({ swipe: true });
    swipe(media, 100, 100 + SWIPE_MIN_PX);
    expect(activeLink(links)).toBe(1);
  });

  it("left moves to the previous one, wrapping from the first to the last", () => {
    const { media, links } = setup({ swipe: true });
    swipe(media, 200, 200 - SWIPE_MIN_PX);
    expect(activeLink(links)).toBe(7);
  });
});

// solutionLinks drops every solution the code has no page for, so the menu it
// hands over can be empty.
describe("SolutionsMenu with no solution to show", () => {
  beforeEach(() => mockWarm.mockReset());

  it("links its picture home, and a swipe across it changes and warms nothing", () => {
    const { container } = render(
      <SolutionsMenu menu={{ items: [] }} classes={CLASSES} sizes="21rem" swipe />,
    );
    const media = container.querySelector<HTMLElement>("[data-solutions-media]")!;
    expect(media).toHaveAttribute("href", "/");
    swipe(media, 300, 100);
    expect(media).toHaveAttribute("href", "/");
    expect(mockWarm).not.toHaveBeenCalled();
  });
});
