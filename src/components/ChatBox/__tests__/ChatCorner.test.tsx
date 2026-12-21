import { act, render, renderHook, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { ui } from "../../../content/ui";
import { ChatCorner, useStandAside } from "../ChatCorner";

/**
 * The corner production draws while the chat is off: the WhatsApp link in the
 * chat's landmark, standing aside from the hero's pause button as the
 * launcher does, without a line of the chat box's code.
 */

let mockPath = "/pricing";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

const NUMBER = "971543755150";
const corner = () => <ChatCorner whatsapp={NUMBER} />;
const region = (locale: "en" | "ar" = "en") =>
  screen.getByRole("complementary", { name: ui(locale).chat.region });
const link = () => screen.getByRole("link", { name: /WhatsApp/ });

// jsdom has no IntersectionObserver: a stand-in the test drives.
let watched: {
  callback: (entries: { isIntersecting: boolean }[]) => void;
  options?: IntersectionObserverInit | undefined;
  target?: Element;
}[];
const real = window.IntersectionObserver;
const realMatchMedia = window.matchMedia;
function observe() {
  watched = [];
  window.IntersectionObserver = class {
    record: (typeof watched)[number];
    constructor(
      callback: (typeof watched)[number]["callback"],
      options?: IntersectionObserverInit,
    ) {
      this.record = { callback, options };
      watched.push(this.record);
    }
    observe(target: Element) {
      this.record.target = target;
    }
    disconnect() {}
    unobserve() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
}
const inView = (on: boolean) =>
  act(() => watched.at(-1)!.callback([{ isIntersecting: !on }, { isIntersecting: on }]));

beforeEach(() => {
  mockPath = "/pricing";
});
afterEach(() => {
  window.IntersectionObserver = real;
  window.matchMedia = realMatchMedia;
  document.querySelector("[data-hero], [data-keep-clear]")?.remove();
  localStorage.clear();
});

describe("ChatCorner, while the chat is off", () => {
  it("is the WhatsApp link alone, in the chat's landmark, masked in Clarity", () => {
    render(corner());
    expect(region()).toContainElement(link());
    expect(region()).toHaveAttribute("data-chat");
    expect(region()).toHaveAttribute("data-clarity-mask", "true");
    expect(link()).toHaveAccessibleName("Message us on WhatsApp (opens in a new tab)");
    expect(link().getAttribute("href")).toMatch(/^https:\/\/wa\.me\/971543755150\?text=/);
    expect(link().querySelector("img")).toHaveAttribute("alt", "WhatsApp");
    expect(link().querySelector("img")).toHaveAttribute("loading", "lazy");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("asks the server nothing, even with a chat remembered from when it was on", async () => {
    localStorage.setItem("smarthaus-chat", "chat-1");
    const fetch = jest.fn();
    global.fetch = fetch;
    render(corner());
    await act(async () => {});
    expect(fetch).not.toHaveBeenCalled();
    Reflect.deleteProperty(global, "fetch");
  });

  it("speaks Arabic on an Arabic page", () => {
    mockPath = "/ar/pricing";
    render(corner());
    expect(region("ar")).toContainElement(screen.getByRole("link"));
    expect(screen.getByRole("link")).toHaveAccessibleName(
      ui("ar").messageWhatsApp + ui("ar").newTab,
    );
  });

  it("ships in the server's HTML, marked to stand aside but never out of reach before anything is known", () => {
    const html = renderToString(corner());
    expect(html).toContain('aria-label="Message us on WhatsApp (opens in a new tab)"');
    expect(html).toMatch(/<aside[^>]*data-shy/);
    expect(html).not.toMatch(/<aside[^>]*inert/);
  });

  it("watches nothing on a page with no hero and no form, and is never out of reach", () => {
    // No IntersectionObserver here: making one would throw.
    render(corner());
    expect(region()).not.toHaveAttribute("inert");
  });
});

describe("ChatCorner, beside the hero's pause button", () => {
  beforeEach(() => {
    observe();
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<section data-hero><button type="button" data-pause>Pause</button></section>',
    );
  });

  it("stands aside, out of the tab order, while the pause button is on screen, and comes back", () => {
    render(corner());
    expect(watched.at(-1)!.target).toHaveAttribute("data-pause");
    expect(watched.at(-1)!.options).toEqual({ rootMargin: "0px" });
    inView(true);
    expect(region()).toHaveAttribute("data-shy");
    expect(region()).toHaveAttribute("inert");
    inView(false);
    expect(region()).not.toHaveAttribute("data-shy");
    expect(region()).not.toHaveAttribute("inert");
  });

  it("forgets the last page's answer on a new page, until the observer answers again", () => {
    const { rerender } = render(corner());
    inView(false);
    expect(region()).not.toHaveAttribute("data-shy");
    mockPath = "/about";
    rerender(corner());
    expect(region()).toHaveAttribute("data-shy");
    expect(region()).not.toHaveAttribute("inert");
  });
});

describe("useStandAside", () => {
  beforeEach(() => {
    observe();
  });

  it("held, keeps the launcher in reach over the pause button", () => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<section data-hero><button type="button" data-pause>Pause</button></section>',
    );
    const { result } = renderHook(() => useStandAside(true));
    inView(true);
    expect(result.current).toEqual({ "data-shy": undefined, inert: undefined });
  });

  it("takes an answer with no entries as the button off screen, so it comes back into reach", () => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<section data-hero><button type="button" data-pause>Pause</button></section>',
    );
    const { result } = renderHook(() => useStandAside(false));
    inView(true);
    expect(result.current).toEqual({ "data-shy": true, inert: true });
    act(() => watched.at(-1)!.callback([]));
    expect(result.current).toEqual({ "data-shy": undefined, inert: undefined });
  });

  it.each([
    ["from lg, only once they are down where it floats", true, "-70% 0px 0px"],
    ["on a phone, wherever on the screen they are", false, "0px"],
  ])("watches a form's own buttons %s", (_, wide, rootMargin) => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      "<div data-keep-clear><button>Next</button></div>",
    );
    window.matchMedia = ((query: string) => ({
      matches: wide && query === "(min-width: 1024px)",
      media: query,
    })) as never;
    const { result } = renderHook(() => useStandAside(false));
    expect(watched.at(-1)!.target).toHaveAttribute("data-keep-clear");
    expect(watched.at(-1)!.options).toEqual({ rootMargin });
    inView(true);
    expect(result.current).toEqual({ "data-shy": true, inert: true });
  });
});
