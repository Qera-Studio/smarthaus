// CI's Linux Chrome rendered the link row ~10px wider than the macOS value the stylesheet had
// hard-coded, and the capsule's gaps shrank from 77px to 72px: this pins the measurement instead.
import { render } from "@testing-library/react";
import { trackNavWidths } from "../measure";
import { NavShell } from "../NavShell";

jest.mock("next/navigation", () => ({ usePathname: () => "/" }));

type Delivered = { target: Element; inlineSize: number };

class FakeResizeObserver {
  static all: FakeResizeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;
  constructor(public callback: ResizeObserverCallback) {
    FakeResizeObserver.all.push(this);
  }
  observe(target: Element) {
    this.observed.push(target);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  deliver(...batch: Delivered[]) {
    const entries = batch.map(
      ({ target, inlineSize }) =>
        ({
          target,
          borderBoxSize: [{ inlineSize, blockSize: 20 }],
        }) as unknown as ResizeObserverEntry,
    );
    this.callback(entries, this as unknown as ResizeObserver);
  }
}

const originalRO = window.ResizeObserver;
const originalIO = window.IntersectionObserver;
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  FakeResizeObserver.all = [];
  window.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  window.ResizeObserver = originalRO;
  window.IntersectionObserver = originalIO;
  window.matchMedia = originalMatchMedia;
  document.body.innerHTML = "";
});

/** The header, its link row and CTA, measured by trackNavWidths. */
function start() {
  const header = document.createElement("header");
  const links = document.createElement("nav");
  const cta = document.createElement("span");
  header.append(links, cta);
  document.body.append(header);
  const stop = trackNavWidths(header, links, cta);
  const css = (name: string) => header.style.getPropertyValue(name);
  return { header, links, cta, stop, css, observer: FakeResizeObserver.all[0]! };
}

describe("trackNavWidths", () => {
  it("observes the link row and the CTA, and nothing else", () => {
    const { links, cta } = start();
    expect(FakeResizeObserver.all).toHaveLength(1);
    expect(FakeResizeObserver.all[0]!.observed).toEqual([links, cta]);
  });

  it("writes nothing until the observer reports", () => {
    const { css } = start();
    expect(css("--nav-links-row")).toBe("");
    expect(css("--nav-cta-width")).toBe("");
  });

  it.each([
    ["writes the row's rendered width to --nav-links-row", { links: 394 }, "394px", ""],
    ["writes the CTA's rendered width to --nav-cta-width", { cta: 131 }, "", "131px"],
    ["writes both from one batch", { links: 384, cta: 129 }, "384px", "129px"],
    [
      "keeps sub-pixel widths exact, so the two gaps stay equal to the pixel",
      { links: 393.671875, cta: 129.5 },
      "393.671875px",
      "129.5px",
    ],
  ])("%s", (_name, sizes: { links?: number; cta?: number }, row, ctaWidth) => {
    const { links, cta, css, observer } = start();
    const targets = { links, cta };
    observer.deliver(
      ...Object.entries(sizes).map(([key, inlineSize]) => ({
        target: targets[key as keyof typeof targets],
        inlineSize,
      })),
    );
    expect(css("--nav-links-row")).toBe(row);
    expect(css("--nav-cta-width")).toBe(ctaWidth);
  });

  it("lets the newest entry win when one target reports twice in a batch", () => {
    // The same stale-entry trap the IntersectionObservers fell into.
    const { links, css, observer } = start();
    observer.deliver({ target: links, inlineSize: 380 }, { target: links, inlineSize: 394 });
    expect(css("--nav-links-row")).toBe("394px");
  });

  it("re-writes when a width changes later, as when the web font lands", () => {
    const { links, css, observer } = start();
    observer.deliver({ target: links, inlineSize: 360 });
    observer.deliver({ target: links, inlineSize: 384 });
    expect(css("--nav-links-row")).toBe("384px");
  });

  it("disconnects on cleanup", () => {
    const { stop, observer } = start();
    expect(observer.disconnected).toBe(false);
    stop();
    expect(observer.disconnected).toBe(true);
  });

  it("writes only to the header it was given", () => {
    const { links, cta, observer } = start();
    observer.deliver({ target: links, inlineSize: 394 });
    expect(links.style.getPropertyValue("--nav-links-row")).toBe("");
    expect(cta.style.getPropertyValue("--nav-links-row")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--nav-links-row")).toBe("");
  });
});

describe("NavShell measures its own row and CTA", () => {
  beforeEach(() => {
    window.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
  });

  function renderNav() {
    const result = render(
      <NavShell
        brandMark={<span>mark</span>}
        brandFull={<span>full</span>}
        solutions={<span>solutions</span>}
        links={
          <ul>
            <li>Solutions</li>
          </ul>
        }
        cta={<a href="/contact">Book a site visit</a>}
        footer={<span>foot</span>}
        inverse={null}
      />,
    );
    const header = document.querySelector("header")!;
    const links = document.querySelector('[aria-label="Primary"]')!;
    const observer = FakeResizeObserver.all.find((o) => o.observed[0] === links)!;
    return { ...result, header, observer };
  }

  it("observes the Primary nav and the slot that holds the CTA", () => {
    const { observer } = renderNav();
    const [links, cta] = observer.observed;
    expect(links).toHaveAttribute("aria-label", "Primary");
    expect(links!.tagName).toBe("NAV");
    expect(links).toContainElement(document.querySelector("ul"));
    expect(cta!.tagName).toBe("SPAN");
    expect(cta!.firstElementChild).toHaveAttribute("href", "/contact");
  });

  it("writes the measured widths onto the header, where the stylesheet reads them", () => {
    const { header, observer } = renderNav();
    const [links, cta] = observer.observed;
    observer.deliver({ target: links!, inlineSize: 394 }, { target: cta!, inlineSize: 131 });
    expect(header.style.getPropertyValue("--nav-links-row")).toBe("394px");
    expect(header.style.getPropertyValue("--nav-cta-width")).toBe("131px");
  });

  it("stops observing when the nav unmounts", () => {
    const { observer, unmount } = renderNav();
    unmount();
    expect(observer.disconnected).toBe(true);
  });
});
