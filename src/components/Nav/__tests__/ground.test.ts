import { darkBoxes, groundPath, LIGHT_HOLD_MS, trackGround, watchGround } from "../ground";

/**
 * Where the page is dark, for the bar that passes over it (checklist 71).
 * jsdom lays nothing out, so each box is given the numbers a browser would:
 * its place on the page through offsetTop, and on the screen through its rect.
 * e2e/nav-dark-ground.spec.ts reads the painted bar over the real pages.
 */

type Place = { left?: number; right?: number; top?: number; height?: number; border?: number };

/** `el`, laid out: `top` from its offset parent, `left` and `right` on the screen. */
function lay<T extends HTMLElement>(
  el: T,
  { left = 0, right = 1000, top = 0, height = 400, border = 0 }: Place = {},
): T {
  const set = (name: string, get: () => unknown) =>
    Object.defineProperty(el, name, { configurable: true, get });
  set("offsetTop", () => top);
  set("offsetHeight", () => height);
  set("clientTop", () => border);
  // A positioned ancestor, marked so; the body otherwise, as the browser has it.
  set("offsetParent", () => el.parentElement?.closest("[data-positioned]") ?? null);
  el.getBoundingClientRect = () =>
    ({ left, right, top, bottom: top + height, width: right - left, height }) as DOMRect;
  return el;
}

function add(html: string, place?: Place, parent: Element = document.querySelector("main")!) {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const el = holder.firstElementChild as HTMLElement;
  parent.append(el);
  return lay(el, place);
}

/** The bar, 200 to 800 on a 1000px screen. */
let header: HTMLElement;

/** Each watcher listens on the document, so it is let go with its test. */
const stops: (() => void)[] = [];
const kept = (stop: () => void) => {
  stops.push(stop);
  return stop;
};
const track = (...args: Parameters<typeof trackGround>) => kept(trackGround(...args));
const watch = (...args: Parameters<typeof watchGround>) => kept(watchGround(...args));

beforeEach(() => {
  document.body.innerHTML = "<header></header><main></main>";
  window.innerWidth = 1000;
  window.innerHeight = 800;
  header = lay(document.querySelector("header")!, { left: 200, right: 800, top: 12, height: 60 });
});

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** The path's boxes, as [left, top, right, bottom]. */
const boxesOf = (path: string) =>
  [...path.matchAll(/M([\d.-]+) ([\d.-]+)H([\d.-]+)V([\d.-]+)H([\d.-]+)z/g)].map((m) => {
    expect(m[5]).toBe(m[1]);
    return m.slice(1, 5).map(Number);
  });

describe("darkBoxes", () => {
  it.each([
    ["the homepage's hero", "<section data-hero></section>"],
    ["a solution's picture", "<div data-solution-picture></div>"],
    ["the contact card", "<section data-contact-card></section>"],
    ["a dark section or card", '<section data-ground="dark"></section>'],
    ["a solid button", '<a data-variant="solid">Book</a>'],
  ])("finds %s", (_what, html) => {
    const box = add(html);
    expect(darkBoxes()).toEqual([box]);
  });

  it("takes the Process sheets as one stretch, the list they pin in", () => {
    const section = add("<section data-process><ol><li></li><li></li></ol></section>");
    const list = lay(section.querySelector("ol")!, { height: 5000 });
    for (const sheet of section.querySelectorAll("li")) lay(sheet);
    expect(darkBoxes()).toEqual([list]);
  });

  it("finds the footer, which is outside the page's main", () => {
    const footer = lay(document.createElement("footer"));
    document.body.append(footer);
    expect(darkBoxes()).toEqual([footer]);
  });

  // The bar's own button is solid too, and would have marked itself dark.
  it("never finds the bar's own parts, or anything else outside main", () => {
    add('<a data-variant="solid">Book</a>', {}, header);
    expect(darkBoxes()).toEqual([]);
  });

  it("finds only the outermost: a dark card's dark button adds nothing", () => {
    const card = add('<div data-ground="dark"><p><a data-variant="solid">Book</a></p></div>');
    lay(card.querySelector("a")!);
    expect(darkBoxes()).toEqual([card]);
  });

  // The hardware's rows on the homepage. A shut one's picture and button keep
  // the size they were last laid out at, and were marked under its neighbours.
  it("skips what a shut row holds, and finds it once the row opens", () => {
    const row = add(
      "<details><summary>Lock</summary><img alt='' /><p></p></details>",
    ) as HTMLDetailsElement;
    const picture = lay(row.querySelector("img")!, { height: 300 });
    const button = add('<a data-variant="solid">View</a>', { height: 39 }, row.querySelector("p")!);
    expect(darkBoxes()).toEqual([]);
    row.open = true;
    expect(darkBoxes()).toEqual([button, picture]);
  });

  it("finds a dark box that a shut row stands in, or beside", () => {
    const card = add('<div data-ground="dark"><details><summary>More</summary></details></div>');
    const beside = add("<section data-hero></section>");
    expect(darkBoxes()).toEqual([card, beside]);
  });

  it("skips a box that is not drawn", () => {
    add('<section data-ground="dark"></section>', { height: 0 });
    expect(darkBoxes()).toEqual([]);
  });

  describe("photographs", () => {
    it("counts one as dark, whatever it shows", () => {
      const img = add('<img alt="A villa" />', { height: 300 });
      expect(darkBoxes()).toEqual([img]);
    });

    it("takes a filling picture's frame: the picture is taller, to slide through it", () => {
      const frame = add("<div data-positioned><img data-nimg='fill' alt='A villa' /></div>", {
        height: 400,
      });
      lay(frame.querySelector("img")!, { height: 500 });
      expect(darkBoxes()).toEqual([frame]);
    });

    it("takes the picture itself when its frame is not laid out", () => {
      const img = add("<img data-nimg='fill' alt='A villa' />", { height: 500 });
      expect(darkBoxes()).toEqual([img]);
    });

    it("leaves out an icon, under 64px tall", () => {
      add('<img alt="A lock" />', { height: 63 });
      expect(darkBoxes()).toEqual([]);
      const img = add('<img alt="A villa" />', { height: 64 });
      expect(darkBoxes()).toEqual([img]);
    });

    it("counts a picture inside a dark card once, as the card", () => {
      const card = add('<div data-ground="dark"><img alt="A villa" /></div>');
      lay(card.querySelector("img")!, { height: 300 });
      expect(darkBoxes()).toEqual([card]);
    });
  });
});

describe("groundPath", () => {
  it("is nothing for a page with nothing dark on it", () => {
    expect(groundPath(header, [])).toBe("");
  });

  it("measures across from the bar's left edge and down from the top of the page", () => {
    const card = add("<div></div>", { left: 300, right: 700, top: 2000, height: 400 });
    expect(boxesOf(groundPath(header, [card]))).toEqual([[100, 2000, 500, 2400]]);
  });

  it("adds up every positioned box above it, borders included", () => {
    const outer = add("<div data-positioned></div>", { top: 1000, border: 2 });
    const inner = add("<div data-positioned></div>", { top: 300, border: 1 }, outer);
    const card = add("<div></div>", { left: 300, right: 700, top: 50, height: 100 }, inner);
    expect(boxesOf(groundPath(header, [card]))[0]).toEqual([100, 1353, 500, 1453]);
  });

  // getBoundingClientRect counts the scroll reveal's 28px rise, and marked a
  // waiting card that much too low.
  it("reads where a box is laid out, not where a reveal has it for now", () => {
    const card = add("<div></div>", { left: 300, right: 700, top: 2000, height: 400 });
    card.getBoundingClientRect = () =>
      ({ left: 300, right: 700, top: 528, bottom: 928, width: 400, height: 400 }) as DOMRect;
    expect(boxesOf(groundPath(header, [card]))[0]).toEqual([100, 2000, 500, 2400]);
  });

  it.each([
    ["the hero", "section", { "data-hero": "" }],
    ["the footer", "footer", {}],
  ])("runs %s to both edges of the screen, past its own column", (_what, tag, attributes) => {
    const box = lay(document.createElement(tag), { left: 100, right: 900, top: 3000 });
    for (const [name, value] of Object.entries(attributes)) box.setAttribute(name, value);
    document.body.append(box);
    expect(boxesOf(groundPath(header, [box]))).toEqual([[-200, 3000, 800, 3400]]);
  });

  describe("light too narrow to see", () => {
    it("takes an edge up to 16px inside the bar's out to the bar's", () => {
      const near = add("<div></div>", { left: 215, right: 785, top: 2000 });
      expect(boxesOf(groundPath(header, [near]))[0]).toEqual([0, 2000, 600, 2400]);
    });

    it("leaves one 16px in where it is", () => {
      const far = add("<div></div>", { left: 216, right: 784, top: 2000 });
      expect(boxesOf(groundPath(header, [far]))[0]).toEqual([16, 2000, 584, 2400]);
    });

    it("keeps a box that already reaches past the bar as wide as it is", () => {
      const wide = add("<div></div>", { left: 50, right: 950, top: 2000 });
      expect(boxesOf(groundPath(header, [wide]))[0]).toEqual([-150, 2000, 750, 2400]);
    });

    // About's and the packages page's rows: the gap cut a sliver of the dark
    // copy down through the middle of the bar's button.
    it("fills the gap between two pictures side by side", () => {
      const one = add("<div></div>", { left: 300, right: 496, top: 2000 });
      const two = add("<div></div>", { left: 504, right: 700, top: 2000 });
      expect(boxesOf(groundPath(header, [one, two]))).toContainEqual([296, 2000, 304, 2400]);
    });

    it("but only for as tall as both of them stand", () => {
      const one = add("<div></div>", { left: 300, right: 496, top: 2000, height: 400 });
      const two = add("<div></div>", { left: 504, right: 700, top: 2100, height: 400 });
      expect(boxesOf(groundPath(header, [one, two]))).toContainEqual([296, 2100, 304, 2400]);
    });

    it("not a gap wide enough to be the page, nor between boxes that do not meet", () => {
      const one = add("<div></div>", { left: 300, right: 400, top: 2000 });
      const apart = add("<div></div>", { left: 417, right: 500, top: 2000 });
      expect(boxesOf(groundPath(header, [one, apart]))).toHaveLength(2);
      const below = add("<div></div>", { left: 410, right: 500, top: 2500 });
      expect(boxesOf(groundPath(header, [one, below]))).toHaveLength(2);
    });

    it("fills the gap between two stacked one over the other", () => {
      const over = add("<div></div>", { left: 300, right: 700, top: 2000, height: 400 });
      const under = add("<div></div>", { left: 300, right: 700, top: 2408, height: 400 });
      expect(boxesOf(groundPath(header, [over, under]))).toContainEqual([100, 2400, 500, 2408]);
    });

    // The packages page on a phone: one picture over two. Filled only under
    // each of the two, the crossing of the gaps stayed light.
    it("leaves no hole where a picture stands over the gap between two others", () => {
      const over = add("<div></div>", { left: 300, right: 700, top: 2000, height: 400 });
      const one = add("<div></div>", { left: 300, right: 496, top: 2408, height: 400 });
      const two = add("<div></div>", { left: 504, right: 700, top: 2408, height: 400 });
      const boxes = boxesOf(groundPath(header, [over, one, two]));
      const covered = (x: number, y: number) =>
        boxes.some(([l, t, r, b]) => x >= l! && x <= r! && y >= t! && y <= b!);
      // The crossing itself, and the middle of each gap.
      for (const [x, y] of [
        [300, 2404],
        [300, 2600],
        [200, 2404],
        [400, 2404],
      ] as const) {
        expect([x, y, covered(x, y)]).toEqual([x, y, true]);
      }
    });
  });

  // It paints up behind the contact bar and the nav, past its own box, and the
  // bar rides over it before it sticks.
  it("starts a box near the top of the page at the very top", () => {
    const hero = add("<section></section>", { left: 200, right: 800, top: 127, height: 700 });
    expect(boxesOf(groundPath(header, [hero]))[0]).toEqual([0, 0, 600, 827]);
    const next = add("<section></section>", { left: 200, right: 800, top: 128, height: 700 });
    expect(boxesOf(groundPath(header, [next]))[0]).toEqual([0, 128, 600, 828]);
  });
});

// --- The observers ------------------------------------------------------------

class FakeResize {
  static all: FakeResize[] = [];
  targets: Element[] = [];
  disconnected = false;
  constructor(public fire: () => void) {
    FakeResize.all.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  disconnect() {
    this.disconnected = true;
  }
}

class FakeIntersection {
  static all: FakeIntersection[] = [];
  targets: Element[] = [];
  disconnected = false;
  constructor(
    public callback: (entries: { target: Element; isIntersecting: boolean }[]) => void,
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

const originals = { ro: window.ResizeObserver, io: window.IntersectionObserver };

beforeEach(() => {
  FakeResize.all = [];
  FakeIntersection.all = [];
  window.ResizeObserver = FakeResize as unknown as typeof ResizeObserver;
  window.IntersectionObserver = FakeIntersection as unknown as typeof IntersectionObserver;
});

afterEach(() => {
  window.ResizeObserver = originals.ro;
  window.IntersectionObserver = originals.io;
});

describe("trackGround", () => {
  const plane = () => document.createElement("div");

  it("cuts the plane to the page's dark boxes, and again as the page grows", () => {
    const cut = plane();
    track(header, cut);
    const [observer] = FakeResize.all;
    const card = add('<div data-ground="dark"></div>', { left: 300, right: 700, top: 2000 });
    observer!.fire();
    expect(cut.style.clipPath).toBe('path("M100 2000H500V2400H100z")');
    // An answer opened above it.
    lay(card, { left: 300, right: 700, top: 2120 });
    observer!.fire();
    expect(cut.style.clipPath).toBe('path("M100 2120H500V2520H100z")');
  });

  it("goes back to the stylesheet's empty cut on a page with nothing dark", () => {
    const cut = plane();
    const card = add('<div data-ground="dark"></div>');
    track(header, cut);
    FakeResize.all[0]!.fire();
    expect(cut.style.clipPath).not.toBe("");
    card.remove();
    FakeResize.all[0]!.fire();
    expect(cut.style.clipPath).toBe("");
  });

  // The body grows when the footer makes room for the cookie banner, as another
  // observer reports, and WebKit logged that as a loop (2026-12-20).
  it("watches the page's content and the bar, never the body", () => {
    track(header, plane());
    expect(FakeResize.all[0]!.targets).toEqual([document.querySelector("main"), header]);
  });

  it("stops watching when it is told to", () => {
    const cut = plane();
    const stop = track(header, cut);
    const row = add("<details><summary>Lock</summary></details>");
    add('<div data-ground="dark"></div>');
    stop();
    expect(FakeResize.all[0]!.disconnected).toBe(true);
    row.dispatchEvent(new Event("toggle"));
    expect(cut.style.clipPath).toBe("");
  });

  // Two rows whose words run to as many lines: one picture gives way to
  // another further down, and the page is exactly as tall as it was.
  it("cuts again as a row opens in a page that has not grown", () => {
    const cut = plane();
    track(header, cut);
    const [one, two] = [2000, 2500].map((top) => {
      const row = add("<details><summary>Lock</summary><img alt='' /></details>");
      lay(row.querySelector("img")!, { left: 300, right: 700, top, height: 300 });
      return row as HTMLDetailsElement;
    });
    one!.open = true;
    FakeResize.all[0]!.fire();
    expect(boxesOf(cut.style.clipPath)).toEqual([[100, 2000, 500, 2300]]);
    one!.open = false;
    two!.open = true;
    two!.dispatchEvent(new Event("toggle"));
    expect(boxesOf(cut.style.clipPath)).toEqual([[100, 2500, 500, 2800]]);
  });
});

describe("watchGround", () => {
  const observer = () => FakeIntersection.all.at(-1)!;
  const look = () => FakeResize.all[0]!.fire();
  const hold = (ms = LIGHT_HOLD_MS) => jest.advanceTimersByTime(ms);

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("looks only at the strip of screen the bar lies on", () => {
    watch(header, jest.fn());
    look();
    // Top, right, bottom and left of a bar 12 to 72 down and 200 to 800 across.
    expect(observer().options.rootMargin).toBe("-12px -200px -728px -200px");
  });

  it("takes in the open panel under it, at the panel's width", () => {
    const panel = lay(document.createElement("div"), { left: 150, right: 850 });
    panel.dataset.menuPanel = "";
    header.append(panel);
    header.dataset.menu = "hover";
    header.style.setProperty("--nav-menu-block", "300.5px");
    watch(header, jest.fn());
    look();
    // 800 - 72 - 300.5, rounded towards the sheet so nothing beside it counts.
    expect(observer().options.rootMargin).toBe("-12px -150px -427px -150px");
  });

  it("does not while the panel is shut, or before its height is known", () => {
    const panel = lay(document.createElement("div"), { left: 150, right: 850 });
    panel.dataset.menuPanel = "";
    header.append(panel);
    header.style.setProperty("--nav-menu-block", "300px");
    watch(header, jest.fn());
    look();
    expect(observer().options.rootMargin).toBe("-12px -150px -728px -150px");
    header.dataset.menu = "focus";
    header.style.removeProperty("--nav-menu-block");
    look();
    expect(observer().options.rootMargin).toBe("-12px -150px -728px -150px");
  });

  it("below lg, where the panel has no box, reads the bar alone, which grows itself", () => {
    const panel = lay(document.createElement("div"), { left: 0, right: 0, height: 0 });
    panel.dataset.menuPanel = "";
    header.append(panel);
    header.dataset.menu = "hover";
    header.style.setProperty("--nav-menu-block", "300px");
    watch(header, jest.fn());
    look();
    expect(observer().options.rootMargin).toBe("-12px -200px -728px -200px");
  });

  it("says dark at once while anything dark is under it, and light once the last has gone", () => {
    const [one, two] = [
      add("<div data-solution-picture></div>"),
      add("<div data-solution-picture></div>"),
    ];
    const said = jest.fn();
    watch(header, said);
    look();
    expect(observer().targets).toEqual([one, two]);
    const tell = (target: Element, isIntersecting: boolean) =>
      observer().callback([{ target, isIntersecting }]);
    tell(one, true);
    expect(said).toHaveBeenLastCalledWith("dark");
    tell(two, true);
    tell(one, false);
    hold();
    expect(said).toHaveBeenLastCalledWith("dark");
    tell(two, false);
    hold();
    expect(said).toHaveBeenLastCalledWith("light");
  });

  // Pictures and dark buttons pass under a phone's bar one after another in a
  // fast scroll. The dark glass holds its ink over anything, so the bar stays
  // in it until the light has lasted.
  it("does not say light for a gap between two dark boxes going past", () => {
    const box = add("<div data-solution-picture></div>");
    const said = jest.fn();
    watch(header, said);
    look();
    const tell = (isIntersecting: boolean) =>
      observer().callback([{ target: box, isIntersecting }]);
    tell(true);
    for (let pass = 0; pass < 5; pass += 1) {
      tell(false);
      hold(LIGHT_HOLD_MS - 1);
      tell(true);
    }
    hold(LIGHT_HOLD_MS * 2);
    expect(said).not.toHaveBeenCalledWith("light");
    tell(false);
    hold(LIGHT_HOLD_MS - 1);
    expect(said).not.toHaveBeenCalledWith("light");
    hold(1);
    expect(said).toHaveBeenLastCalledWith("light");
  });

  it("says nothing once it has been let go, a light it was holding included", () => {
    const box = add("<div data-solution-picture></div>");
    const said = jest.fn();
    const stop = watch(header, said);
    look();
    observer().callback([{ target: box, isIntersecting: false }]);
    stop();
    hold(LIGHT_HOLD_MS * 2);
    expect(said).not.toHaveBeenCalled();
  });

  // A phone's browser folds its own bars away in a scroll: the screen grows,
  // and the site's bar goes down with its foot, but nothing on the page moves.
  it("looks again as the screen changes size, and not after it is let go", () => {
    const stop = watch(header, jest.fn());
    look();
    window.innerHeight = 880;
    lay(header, { left: 200, right: 800, top: 92, height: 60 });
    window.dispatchEvent(new Event("resize"));
    expect(observer().options.rootMargin).toBe("-92px -200px -728px -200px");
    stop();
    const looks = FakeIntersection.all.length;
    window.dispatchEvent(new Event("resize"));
    expect(FakeIntersection.all).toHaveLength(looks);
  });

  it("looks again as the menu or the page grows, keeping nothing from the last look", () => {
    const one = add("<div data-solution-picture></div>");
    const said = jest.fn();
    watch(header, said);
    look();
    const first = observer();
    first.callback([{ target: one, isIntersecting: true }]);
    one.remove();
    const two = add("<div data-solution-picture></div>");
    look();
    expect(first.disconnected).toBe(true);
    expect(observer().targets).toEqual([two]);
    observer().callback([{ target: two, isIntersecting: false }]);
    hold();
    // The box that was under it before the look is gone with it.
    expect(said).toHaveBeenLastCalledWith("light");
  });

  it("watches the bar and the page's content for that, and lets all of it go", () => {
    const stop = watch(header, jest.fn());
    expect(FakeResize.all[0]!.targets).toEqual([document.querySelector("main"), header]);
    look();
    stop();
    expect(FakeResize.all[0]!.disconnected).toBe(true);
    expect(observer().disconnected).toBe(true);
    const looks = FakeIntersection.all.length;
    document.querySelector("main")!.dispatchEvent(new Event("toggle"));
    expect(FakeIntersection.all).toHaveLength(looks);
  });

  it("looks again as a row opens, at the picture it holds now", () => {
    const row = add("<details><summary>Lock</summary><img alt='' /></details>");
    const picture = lay(row.querySelector("img")!, { height: 300 });
    watch(header, jest.fn());
    look();
    expect(observer().targets).toEqual([]);
    (row as HTMLDetailsElement).open = true;
    row.dispatchEvent(new Event("toggle"));
    expect(observer().targets).toEqual([picture]);
  });

  it("can be let go before it has looked once", () => {
    const stop = watch(header, jest.fn());
    expect(stop).not.toThrow();
    expect(FakeIntersection.all).toHaveLength(0);
  });
});
