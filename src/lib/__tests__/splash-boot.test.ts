import {
  SPLASH_BOOT_SCRIPT,
  SPLASH_DARK_PATHS,
  SPLASH_EXIT_MS,
  SPLASH_GRACE_MS,
  SPLASH_HOLD_MS,
  SPLASH_MAX_MS,
  SPLASH_SEEN_KEY,
} from "../splash-boot";

/**
 * The loader's boot script, run as the real string it ships as (the same way
 * consent-boot.test.ts runs its script: the string is a constant authored in
 * this repo, not input). jsdom has no document.fonts, no image decoding and no
 * IntersectionObserver, so each test hands the script stand-ins it can hold
 * and release: the four things a first load waits for are the HTML, the
 * fonts, the first screen's pictures and hydration. The fake clock drives
 * Date.now, timers and frames.
 */

const html = document.documentElement;
const state = () => html.getAttribute("data-splash");
const busy = () => html.hasAttribute("data-splash-busy");
const splash = () => document.getElementById("splash")!;
const painted = () => splash().style.getPropertyValue("--splash-progress");
const progress = () => Number(painted());
const pct = () => document.getElementById("splash-pct")!.textContent;
const run = () => new Function(SPLASH_BOOT_SCRIPT)();

/** Lets settled promises and observers run. */
async function flush() {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

/** Lets promises settle, then advances the clock. */
async function wait(ms: number) {
  await flush();
  jest.advanceTimersByTime(ms);
  await flush();
}

let observers: MutationObserver[] = [];
let listeners: [string, EventListenerOrEventListenerObject][] = [];
let decodes: Map<HTMLImageElement, { done: () => void; fail: () => void }>;
let seers: { cb: IntersectionObserverCallback; targets: Element[] }[];

type Page = {
  /** The pictures in the HTML, and whether each is on the first screen. */
  images?: boolean[];
  /** Pictures the page preloads for its stylesheet. */
  preloads?: string[];
  fontsPending?: boolean;
  parsePending?: boolean;
  reducedMotion?: boolean;
  intersectionObserver?: boolean;
};

/** Runs the script over a page, and returns the levers for what is pending. */
function boot({
  images = [],
  preloads = [],
  fontsPending = false,
  parsePending = false,
  reducedMotion = false,
  intersectionObserver = true,
}: Page = {}) {
  for (const on of images) {
    const img = document.createElement("img");
    img.dataset.on = on ? "1" : "";
    document.body.append(img);
  }
  for (const href of preloads) {
    const link = document.createElement("link");
    link.rel = "preload";
    link.setAttribute("as", "image");
    link.href = href;
    document.head.append(link);
  }

  let fontsDone: () => void = () => {};
  const fonts = fontsPending
    ? { ready: new Promise<void>((resolve) => (fontsDone = resolve)) }
    : { ready: Promise.resolve() };
  Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
  Object.defineProperty(document, "readyState", {
    configurable: true,
    value: parsePending ? "loading" : "interactive",
  });
  window.matchMedia = jest.fn().mockReturnValue({ matches: reducedMotion });
  Object.defineProperty(window, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: intersectionObserver
      ? class {
          targets: Element[] = [];
          constructor(cb: IntersectionObserverCallback) {
            seers.push({ cb, targets: this.targets });
          }
          observe(target: Element) {
            this.targets.push(target);
          }
          disconnect() {}
        }
      : undefined,
  });

  run();

  return {
    parse: async () => {
      document.dispatchEvent(new Event("DOMContentLoaded"));
      await flush();
    },
    fontsReady: async () => {
      fontsDone();
      await flush();
    },
    /** The first look at the page: which pictures are on screen. */
    see: async () => {
      for (const { cb, targets } of seers) {
        const entries = targets.map((target) => ({
          target,
          isIntersecting: (target as HTMLElement).dataset.on === "1",
        }));
        cb(entries as unknown as IntersectionObserverEntry[], {} as IntersectionObserver);
      }
      await flush();
    },
    /** Decodes every picture the script is waiting on, or fails them. */
    decode: async (fail = false) => {
      for (const { done, fail: broke } of decodes.values()) (fail ? broke : done)();
      await flush();
    },
    hydrate: async () => {
      html.setAttribute("data-hydrated", "");
      await flush();
    },
  };
}

/** A page whose every check is in at once, but for hydration. */
async function all(page: ReturnType<typeof boot>) {
  await page.parse();
  await page.see();
  await page.decode();
  await page.fontsReady();
}

beforeEach(() => {
  jest.useFakeTimers();
  sessionStorage.clear();
  for (const name of [
    "data-splash",
    "data-splash-ground",
    "data-intro",
    "data-splash-busy",
    "data-hydrated",
    "style",
  ]) {
    html.removeAttribute(name);
  }
  const cover = document.createElement("div");
  cover.id = "splash";
  cover.innerHTML = '<span id="splash-pct">0</span>';
  document.head.replaceChildren();
  document.body.replaceChildren(cover);
  decodes = new Map();
  seers = [];
  Object.defineProperty(HTMLImageElement.prototype, "decode", {
    configurable: true,
    value(this: HTMLImageElement) {
      return new Promise<void>((done, fail) => decodes.set(this, { done, fail: () => fail() }));
    },
  });
  // Each run leaves an observer on <html> and a listener on the document; the
  // next test's script must be the only one listening.
  listeners = [];
  const listen = document.addEventListener.bind(document);
  jest.spyOn(document, "addEventListener").mockImplementation((type, fn, options) => {
    if (fn) listeners.push([type, fn]);
    listen(type, fn, options);
  });
  const Real = MutationObserver;
  observers = [];
  window.MutationObserver = class extends Real {
    constructor(cb: MutationCallback) {
      super(cb);
      observers.push(this);
    }
  };
});

afterEach(() => {
  for (const o of observers) o.disconnect();
  for (const [type, fn] of listeners) document.removeEventListener(type, fn);
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("whether this load gets the splash", () => {
  it("covers the first load in a tab, and remembers that it has", () => {
    boot();
    expect(state()).toBe("show");
    expect(sessionStorage.getItem(SPLASH_SEEN_KEY)).toBe("1");
  });

  it("skips it on any later load in the same tab, before anything moves", async () => {
    sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
    boot();
    expect(state()).toBe("skip");
    await wait(SPLASH_MAX_MS * 2);
    expect(state()).toBe("skip");
    expect(busy()).toBe(false);
    expect(painted()).toBe("");
  });

  it("holds a later load at parsing until the HTML is all in, and only then skips", async () => {
    sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
    const page = boot({ parsePending: true });
    expect(state()).toBe("parsing");
    await wait(SPLASH_MAX_MS * 2);
    expect(state()).toBe("parsing");
    await page.parse();
    expect(state()).toBe("skip");
    expect(busy()).toBe(false);
  });

  it("leaves it hidden when storage is blocked, rather than showing it on every load", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    boot();
    expect(state()).toBeNull();
  });
});

describe("the ground it covers the page with", () => {
  const ground = () => html.getAttribute("data-splash-ground");
  afterEach(() => window.history.replaceState(null, "", "/"));

  it.each(SPLASH_DARK_PATHS)("is the dark hero's at %s, decided before anything paints", (path) => {
    window.history.replaceState(null, "", path);
    boot({ parsePending: true });
    expect(ground()).toBe("dark");
  });

  it.each(["/contact", "/ar/pricing", "/solutions/cameras"])("is the page's own at %s", (path) => {
    window.history.replaceState(null, "", path);
    boot({ parsePending: true });
    expect(ground()).toBeNull();
  });

  it("is not marked on a load that skips the splash", () => {
    sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
    boot();
    expect(ground()).toBeNull();
  });
});

describe("the homepage opening", () => {
  const intro = () => html.hasAttribute("data-intro");

  it("is marked on the first load, with the splash", () => {
    boot();
    expect(intro()).toBe(true);
  });

  it("is marked on a reload too, when the splash is skipped", () => {
    sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
    boot();
    expect(state()).toBe("skip");
    expect(intro()).toBe(true);
  });

  it("is marked even when storage is blocked and the splash stays hidden", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    boot();
    expect(state()).toBeNull();
    expect(intro()).toBe(true);
  });

  it("stays marked after the splash has gone", async () => {
    boot();
    await wait(SPLASH_MAX_MS + SPLASH_EXIT_MS);
    expect(state()).toBe("done");
    expect(intro()).toBe(true);
  });
});

describe("a page that is ready inside the grace", () => {
  it("is let through at once, with no loader and no fade", async () => {
    const page = boot({ images: [true] });
    await all(page);
    await page.hydrate();
    await wait(40);
    expect(state()).toBe("done");
    expect(busy()).toBe(false);
    expect(painted()).toBe("");
  });

  it("never shows the loader afterwards", async () => {
    const page = boot();
    await all(page);
    await page.hydrate();
    await wait(SPLASH_MAX_MS * 2);
    expect(state()).toBe("done");
    expect(busy()).toBe(false);
  });

  it.each([
    ["the HTML", "parse"],
    ["the fonts", "fontsReady"],
    ["the first screen's pictures", "decode"],
    ["hydration", "hydrate"],
  ] as const)("waits for %s", async (_, last) => {
    const page = boot({ images: [true], parsePending: true, fontsPending: true });
    const steps = ["parse", "see", "decode", "fontsReady", "hydrate"] as const;
    for (const step of steps) if (step !== last) await page[step]();
    await wait(SPLASH_GRACE_MS - 100);
    expect(state()).toBe("show");
    await page[last]();
    // The pictures are only looked for once the HTML is in.
    if (last === "parse") {
      await page.see();
      await page.decode();
    }
    await wait(40);
    expect(state()).toBe("done");
    expect(busy()).toBe(false);
  });
});

describe("a page that is slower than the grace", () => {
  it("shows the loader at the grace, not before", async () => {
    boot({ parsePending: true });
    await wait(SPLASH_GRACE_MS - 1);
    expect(busy()).toBe(false);
    expect(painted()).toBe("");
    await wait(1);
    expect(busy()).toBe(true);
    expect(state()).toBe("show");
    expect(pct()).toBe("0");
  });

  it("stays up its hold once shown, so it never flickers, then completes the bar and fades", async () => {
    const page = boot();
    await all(page);
    await wait(SPLASH_GRACE_MS + 100);
    expect(busy()).toBe(true);
    await page.hydrate();
    // Up at the grace, so it holds until grace + hold.
    await wait(SPLASH_HOLD_MS - 101);
    expect(state()).toBe("show");
    await wait(1);
    expect(state()).toBe("leaving");
    expect(progress()).toBe(1);
    expect(pct()).toBe("100");
    await wait(SPLASH_EXIT_MS - 1);
    expect(state()).toBe("leaving");
    await wait(1);
    expect(state()).toBe("done");
  });

  it("leaves within two frames once ready, when its hold is already served", async () => {
    const page = boot();
    await all(page);
    await wait(2000);
    expect(state()).toBe("show");
    await page.hydrate();
    await wait(40);
    expect(state()).toBe("leaving");
  });

  it("leaves at the cap however the page is doing", async () => {
    boot({ parsePending: true, fontsPending: true });
    await wait(SPLASH_MAX_MS - 1);
    expect(state()).toBe("show");
    await wait(1);
    expect(state()).toBe("leaving");
    await wait(SPLASH_EXIT_MS);
    expect(state()).toBe("done");
  });

  it("takes itself down at once if anything after covering the page throws", () => {
    Object.defineProperty(document, "fonts", { configurable: true, value: undefined });
    window.matchMedia = jest.fn(() => {
      throw new Error("broken");
    });
    run();
    expect(state()).toBe("done");
  });
});

describe("the fonts", () => {
  /** A stylesheet still on its way, as at DOMContentLoaded on a slow connection. */
  function sheet() {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/site.css";
    document.head.append(link);
    return link;
  }

  it("are asked for only once the stylesheets that name them are in", async () => {
    const link = sheet();
    const layout = jest.spyOn(document.body, "getBoundingClientRect");
    const page = boot();
    await all(page);
    await page.hydrate();
    await wait(100);
    expect(layout).not.toHaveBeenCalled();
    expect(state()).toBe("show");
    link.dispatchEvent(new Event("load"));
    await wait(40);
    expect(layout).toHaveBeenCalled();
    expect(state()).toBe("done");
  });

  it("wait for every stylesheet, and take one that fails as in", async () => {
    const first = sheet();
    const second = sheet();
    const page = boot();
    await all(page);
    await page.hydrate();
    first.dispatchEvent(new Event("load"));
    await wait(100);
    expect(state()).toBe("show");
    second.dispatchEvent(new Event("error"));
    await wait(40);
    expect(state()).toBe("done");
  });

  it("count as in where the browser has no font loading to ask", async () => {
    const page = boot({ parsePending: true });
    Object.defineProperty(document, "fonts", { configurable: true, value: undefined });
    await all(page);
    await page.hydrate();
    await wait(40);
    expect(state()).toBe("done");
  });
});

describe("which pictures it waits for", () => {
  it("only those on the first screen", async () => {
    const page = boot({ images: [true, false] });
    await page.parse();
    await page.see();
    expect(decodes.size).toBe(1);
    const [img] = [...decodes.keys()];
    expect(img!.dataset.on).toBe("1");
    await page.decode();
    await page.hydrate();
    await wait(40);
    expect(state()).toBe("done");
  });

  it("and the pictures the page preloads for its stylesheet, such as the hero's ground", async () => {
    const page = boot({ preloads: ["/hero/glass/ground.webp"] });
    await page.parse();
    await page.see();
    await page.hydrate();
    await wait(100);
    expect(state()).toBe("show");
    expect([...decodes.keys()].map((im) => im.src)).toEqual([
      "http://localhost/hero/glass/ground.webp",
    ]);
    await page.decode();
    await wait(40);
    expect(state()).toBe("done");
  });

  it("but not the responsive preloads, whose <img> is on the page to be seen", async () => {
    const link = document.createElement("link");
    link.rel = "preload";
    link.setAttribute("as", "image");
    link.setAttribute("imagesrcset", "/a.webp 1x");
    document.head.append(link);
    const page = boot();
    await all(page);
    expect(decodes.size).toBe(0);
    await page.hydrate();
    await wait(40);
    expect(state()).toBe("done");
  });

  it("and a picture that fails to load is counted, not waited on until the cap", async () => {
    const page = boot({ images: [true] });
    await page.parse();
    await page.see();
    await page.decode(true);
    await page.hydrate();
    await wait(40);
    expect(state()).toBe("done");
  });

  it("and none, where the browser cannot tell what is on screen", async () => {
    const page = boot({ images: [true], intersectionObserver: false });
    await page.parse();
    await page.hydrate();
    await wait(40);
    expect(decodes.size).toBe(0);
    expect(state()).toBe("done");
  });
});

describe("the bar and the count", () => {
  /** Two checks of five in: the HTML and the first look. */
  async function partway(reducedMotion: boolean) {
    const page = boot({ images: [true], fontsPending: true, reducedMotion });
    await page.parse();
    await page.see();
    return page;
  }

  it("read the share of checks done, never a clock", async () => {
    const page = await partway(true);
    await wait(SPLASH_GRACE_MS + 50);
    expect(progress()).toBeCloseTo(2 / 5);
    expect(pct()).toBe("40");
    await wait(2000);
    expect(progress()).toBeCloseTo(2 / 5);
    await page.fontsReady();
    await wait(20);
    expect(pct()).toBe("60");
    await page.decode();
    await wait(20);
    expect(pct()).toBe("80");
  });

  it("ease toward that share, and never past it", async () => {
    await partway(false);
    await wait(SPLASH_GRACE_MS + 20);
    const early = progress();
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(2 / 5);
    await wait(2000);
    expect(progress()).toBeGreaterThan(early);
    expect(progress()).toBeLessThanOrEqual(2 / 5);
  });

  // Both ran every frame and restyled the whole page each time: 27 times over
  // the homepage's load, a third of a slow phone's work (2026-12-20).
  it("touch nothing outside the loader: no style on <html>, and no node put in or taken out", async () => {
    const digits = document.getElementById("splash-pct")!.firstChild;
    await partway(false);
    await wait(SPLASH_GRACE_MS + 500);
    expect(progress()).toBeGreaterThan(0);
    expect(pct()).not.toBe("0");
    expect(html.getAttribute("style")).toBeNull();
    expect(document.getElementById("splash-pct")!.firstChild).toBe(digits);
  });

  it("are left alone until the splash is in the page, and then taken up", async () => {
    const cover = splash();
    cover.remove();
    boot({ parsePending: true });
    await wait(SPLASH_GRACE_MS + 100);
    expect(state()).toBe("show");
    expect(busy()).toBe(true);
    document.body.append(cover);
    await wait(100);
    expect(progress()).toBeGreaterThan(0);
  });

  it("creep, no further than a quarter, while the HTML is still arriving", async () => {
    boot({ parsePending: true });
    await wait(SPLASH_GRACE_MS + 100);
    const early = progress();
    expect(early).toBeGreaterThan(0);
    await wait(4000);
    expect(progress()).toBeGreaterThan(early);
    expect(progress()).toBeLessThanOrEqual(0.25);
  });

  it("stop moving once it has left", async () => {
    const page = await partway(false);
    await wait(SPLASH_GRACE_MS + 50);
    await page.fontsReady();
    await page.decode();
    await page.hydrate();
    await wait(SPLASH_HOLD_MS + SPLASH_EXIT_MS + 100);
    expect(state()).toBe("done");
    expect(progress()).toBe(1);
    await wait(1000);
    expect(progress()).toBe(1);
  });
});

describe("the script itself", () => {
  it("is ES5, since it runs before any bundle", () => {
    expect(SPLASH_BOOT_SCRIPT).not.toMatch(/=>|`|\?\.|\?\?|\b(let|const|class)\b/);
  });

  it("keeps the grace and the hold inside the cap", () => {
    expect(SPLASH_GRACE_MS + SPLASH_HOLD_MS).toBeLessThan(SPLASH_MAX_MS);
  });
});
