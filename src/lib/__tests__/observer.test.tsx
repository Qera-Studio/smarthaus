// Stale IntersectionObserver entries, found by the nav-shrink e2e test in CI.
//
// A callback can receive several queued entries for one target at once, oldest
// first. Six components read only the first (the villa hero among them,
// deleted in 2.1.0), so when two arrived together they applied the stale
// state and dropped the current one, with no later crossing to correct it. The back-to-top button's dark-ground observer had the
// many-target form of the same mistake.
//
// Every component test below delivers the batch that broke it and asserts the
// NEWEST state wins. Each fails against the code before the fix.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { BANNER_DELAY_MS } from "@/lib/consent";
import { latestEntry } from "@/lib/observer";
import { NavShell } from "@/components/Nav/NavShell";
import { ScrollToTop } from "@/components/ScrollToTop/ScrollToTop";
import { ConsentShell } from "@/components/Consent/ConsentShell";
import { CONSENT_COPY } from "../../../sanity/seed/consent-copy";

jest.mock("next/navigation", () => ({ usePathname: () => "/" }));

// --- A controllable IntersectionObserver ------------------------------------

class FakeObserver {
  static all: FakeObserver[] = [];
  targets: Element[] = [];
  disconnected = false;
  constructor(
    public callback: IntersectionObserverCallback,
    public options?: IntersectionObserverInit,
  ) {
    FakeObserver.all.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  takeRecords() {
    return [];
  }
}

type Sample = { target: Element; isIntersecting: boolean; top?: number; time?: number };

function entry({ target, isIntersecting, top = 0, time = 0 }: Sample) {
  return {
    target,
    isIntersecting,
    time,
    intersectionRatio: isIntersecting ? 1 : 0,
    boundingClientRect: { top },
  } as unknown as IntersectionObserverEntry;
}

function observerOf(target: Element) {
  const found = FakeObserver.all
    .filter((o) => !o.disconnected && o.targets.includes(target))
    .at(-1);
  if (!found) throw new Error(`no live observer for ${target.outerHTML.slice(0, 60)}`);
  return found;
}

// One callback carrying every sample, in the order given: oldest first.
function deliver(target: Element, ...samples: Omit<Sample, "target">[]) {
  const observer = observerOf(target);
  act(() => {
    observer.callback(
      samples.map((s) => entry({ target, ...s })),
      observer as unknown as IntersectionObserver,
    );
  });
}

function stubMatchMedia(matching: (query: string) => boolean) {
  window.matchMedia = ((query: string) => ({
    matches: matching(query),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const originalIO = window.IntersectionObserver;
const originalRO = window.ResizeObserver;
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  FakeObserver.all = [];
  window.IntersectionObserver = FakeObserver as unknown as typeof IntersectionObserver;
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  stubMatchMedia(() => false);
});

afterEach(() => {
  window.IntersectionObserver = originalIO;
  window.ResizeObserver = originalRO;
  window.matchMedia = originalMatchMedia;
  document.body.innerHTML = "";
  document.cookie = "smarthaus_consent=; Max-Age=0; Path=/";
});

const SEEN = { isIntersecting: true };
const GONE = { isIntersecting: false };

// --- The helper -------------------------------------------------------------

describe("latestEntry", () => {
  const el = document.createElement("div");

  it("returns the last entry of a batch", () => {
    const [a, b, c] = [SEEN, GONE, SEEN].map((s) => entry({ target: el, ...s }));
    expect(latestEntry([a!, b!, c!])).toBe(c);
  });

  it("returns the only entry of a batch of one", () => {
    const only = entry({ target: el, ...GONE });
    expect(latestEntry([only])).toBe(only);
  });

  it("returns undefined for an empty batch rather than throwing", () => {
    expect(latestEntry([])).toBeUndefined();
  });
});

// --- Nav --------------------------------------------------------------------

describe("NavShell", () => {
  function renderNav() {
    const footer = document.createElement("footer");
    document.body.append(footer);
    render(
      <NavShell
        brandMark={<span>mark</span>}
        brandFull={<span>full</span>}
        solutions={<span>solutions</span>}
        links={<ul />}
        cta={<a href="/contact">Book</a>}
        footer={<span>foot</span>}
        inverse={null}
      />,
    );
    const header = document.querySelector("header")!;
    const sentinel = header.previousElementSibling!;
    return { header, sentinel, footer };
  }

  it("forms the capsule when the sentinel leaves in the same batch it was seen in", () => {
    const { header, sentinel } = renderNav();
    deliver(sentinel, SEEN, GONE);
    expect(header).toHaveAttribute("data-stuck");
  });

  it("drops the capsule when the sentinel returns in the same batch it left in", () => {
    const { header, sentinel } = renderNav();
    deliver(sentinel, GONE);
    deliver(sentinel, GONE, SEEN);
    expect(header).not.toHaveAttribute("data-stuck");
  });

  it("hides over the footer when the footer arrives in a batch with its earlier absence", () => {
    const { header, footer } = renderNav();
    deliver(footer, GONE, SEEN);
    expect(header).toHaveAttribute("data-at-footer");
    expect(header).toHaveAttribute("inert");
  });

  it("comes back when the footer leaves in a batch with its earlier arrival", () => {
    const { header, footer } = renderNav();
    deliver(footer, SEEN);
    deliver(footer, SEEN, GONE);
    expect(header).not.toHaveAttribute("data-at-footer");
    expect(header).not.toHaveAttribute("inert");
  });

  it("ignores an empty batch", () => {
    const { header, footer } = renderNav();
    deliver(footer, SEEN);
    deliver(footer);
    expect(header).toHaveAttribute("data-at-footer");
  });
});

// --- Back to top ------------------------------------------------------------

describe("ScrollToTop", () => {
  function renderButton(darkSections = 0) {
    const sections = Array.from({ length: darkSections }, () => {
      const s = document.createElement("section");
      s.dataset["ground"] = "dark";
      document.body.append(s);
      return s;
    });
    render(<ScrollToTop />);
    const button = screen.getByRole("button", { hidden: true });
    const sentinel = button.previousElementSibling!;
    return { button, sentinel, sections };
  }

  it("appears when the page top leaves in the same batch it was seen in", () => {
    const { button, sentinel } = renderButton();
    deliver(sentinel, SEEN, GONE);
    expect(button).toHaveAttribute("data-visible");
  });

  it("hides when the page top returns in the same batch it left in", () => {
    const { button, sentinel } = renderButton();
    deliver(sentinel, GONE);
    deliver(sentinel, GONE, SEEN);
    expect(button).not.toHaveAttribute("data-visible");
  });
});

// --- Consent Escape listener --------------------------------------------------

describe("ConsentShell Escape", () => {
  function renderBanner() {
    render(
      <ConsentShell
        copy={CONSENT_COPY}
        intro={<p>intro</p>}
        panelIntro={<p>panel</p>}
        essential={<p>essential</p>}
        analytics={<p>analytics</p>}
        withdraw={<p>withdraw</p>}
        idPrefix="t"
      />,
    );
  }

  it("dismisses the banner on Escape and stores nothing", () => {
    jest.useFakeTimers();
    renderBanner();
    // Once it has arrived: ConsentShell.arrival.test.tsx holds the wait.
    act(() => jest.advanceTimersByTime(BANNER_DELAY_MS));
    const region = screen.getByRole("region", { name: "Cookie preferences" });
    fireEvent.keyDown(document, { key: "Escape" });
    jest.useRealTimers();
    expect(region).not.toBeInTheDocument();
    expect(document.cookie).not.toContain("smarthaus_consent=");
  });

  it("ignores other keys", async () => {
    renderBanner();
    await screen.findByRole("region", { name: "Cookie preferences" });
    fireEvent.keyDown(document, { key: "Enter" });
    expect(screen.getByRole("region", { name: "Cookie preferences" })).toBeInTheDocument();
  });
});
