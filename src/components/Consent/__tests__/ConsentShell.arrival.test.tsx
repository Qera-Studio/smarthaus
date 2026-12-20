// The banner's arrival (Shivanshu, 2026-12-20: "maybe it can appear after 2-3s
// of landing on the website"). It is in the page from the first paint, unseen
// and inert in its own place, fades in once the visitor has had the page to
// themselves for a moment, and takes a press only once it has been there long
// enough to be seen. Compliance's conditions for it are held here and in
// e2e/consent-arrival.spec.ts, which measures what is painted.
import { act, fireEvent, render, screen } from "@testing-library/react";

import { ConsentShell } from "../ConsentShell";
import { applyClarity } from "../../../lib/clarity";
import {
  BANNER_DELAY_MS,
  BANNER_FADE_MS,
  BANNER_GUARD_MS,
  OPEN_PREFERENCES_EVENT,
} from "../../../lib/consent";
import { CONSENT_COPY } from "../../../../sanity/seed/consent-copy";

jest.mock("next/navigation", () => ({ usePathname: () => "/" }));

jest.mock("../../../lib/clarity", () => ({ applyClarity: jest.fn() }));
jest.mock("../../../lib/ga4", () => ({ applyGa4: jest.fn() }));

const originalRO = window.ResizeObserver;

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(applyClarity).mockClear();
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  document.cookie = "smarthaus_consent=; max-age=0; path=/";
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  window.ResizeObserver = originalRO;
  document.documentElement.removeAttribute("data-splash");
  document.cookie = "smarthaus_consent=; max-age=0; path=/";
});

const shell = (standalone = false) => (
  <ConsentShell
    copy={CONSENT_COPY}
    intro={<p>intro</p>}
    panelIntro={<p>panel</p>}
    essential={<p>essential</p>}
    analytics={<p>analytics</p>}
    withdraw={<p>withdraw</p>}
    idPrefix="b"
    standalone={standalone}
  />
);

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const banner = () => screen.queryByRole("region", { name: "Cookie preferences" });

/** What a visitor has: nothing, a card fading in, or one they can use. */
function arrival() {
  const card = banner();
  if (!card) return "gone";
  if (card.hasAttribute("data-waiting")) return "waiting";
  return card.hasAttribute("inert") ? "fading" : "here";
}

/** How many times the wait has been started: React keeps timers of its own. */
function countsStarted() {
  const timeouts = jest.spyOn(globalThis, "setTimeout");
  return () => timeouts.mock.calls.filter(([, ms]) => ms === BANNER_DELAY_MS).length;
}

/** Moves the splash on; its observer answers in a microtask. */
const splash = (state: string) =>
  act(async () => {
    document.documentElement.setAttribute("data-splash", state);
  });

describe("the moment a visitor has to themselves", () => {
  it("is two to three seconds, the delay and the fade together", () => {
    const seen = BANNER_DELAY_MS + BANNER_FADE_MS;
    expect(seen).toBeGreaterThanOrEqual(2000);
    expect(seen).toBeLessThanOrEqual(3000);
  });

  it("then the banner fades in, and takes presses once it has been seen", () => {
    render(shell());
    expect(arrival()).toBe("waiting");
    wait(BANNER_DELAY_MS - 1);
    expect(arrival()).toBe("waiting");
    wait(1);
    expect(arrival()).toBe("fading");
    wait(BANNER_FADE_MS + BANNER_GUARD_MS - 1);
    expect(arrival()).toBe("fading");
    wait(1);
    expect(arrival()).toBe("here");
  });

  it("keeps its place from the first paint, out of reach of a key and a screen reader", () => {
    render(shell());
    expect(banner()).toBeInTheDocument();
    expect(banner()).toHaveAttribute("inert");
    expect(banner()).toHaveAttribute("data-consent-banner");
  });

  it("is never cut short by the fade's end coming first", () => {
    render(shell());
    wait(BANNER_DELAY_MS + BANNER_FADE_MS + BANNER_GUARD_MS);
    expect(arrival()).toBe("here");
    wait(60_000);
    expect(arrival()).toBe("here");
  });

  it("stops counting when the page goes", () => {
    const { unmount } = render(shell());
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("behind the loading splash", () => {
  it("starts counting only once the splash has left", async () => {
    document.documentElement.setAttribute("data-splash", "show");
    render(shell());
    wait(BANNER_DELAY_MS * 3);
    expect(arrival()).toBe("waiting");
    // Fading away still covers the page.
    await splash("leaving");
    wait(BANNER_DELAY_MS * 3);
    expect(arrival()).toBe("waiting");
    await splash("done");
    wait(BANNER_DELAY_MS - 1);
    expect(arrival()).toBe("waiting");
    wait(1);
    expect(arrival()).toBe("fading");
  });

  it("counts once, whatever the splash does afterwards", async () => {
    document.documentElement.setAttribute("data-splash", "leaving");
    const counts = countsStarted();
    render(shell());
    await splash("done");
    expect(counts()).toBe(1);
    await splash("skip");
    expect(counts()).toBe(1);
  });

  it("counts at once in a tab that has seen the splash", () => {
    document.documentElement.setAttribute("data-splash", "skip");
    render(shell());
    wait(BANNER_DELAY_MS);
    expect(arrival()).toBe("fading");
  });

  it("stops listening for the splash when the page goes", async () => {
    document.documentElement.setAttribute("data-splash", "show");
    const counts = countsStarted();
    const { unmount } = render(shell());
    unmount();
    await splash("done");
    expect(counts()).toBe(0);
  });
});

describe("a key or a press before it has arrived", () => {
  // Escape then is for something else, and it dismissed a banner the visitor
  // had never seen: they would not have been asked on that page at all.
  it("is not a dismissal", () => {
    render(shell());
    fireEvent.keyDown(document, { key: "Escape" });
    wait(BANNER_DELAY_MS);
    expect(arrival()).toBe("fading");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(arrival()).toBe("gone");
    expect(document.cookie).not.toContain("smarthaus_consent=");
  });

  it("records nothing: the whole card is inert until it has been up a while", () => {
    render(shell());
    wait(BANNER_DELAY_MS + BANNER_FADE_MS + BANNER_GUARD_MS - 1);
    expect(screen.getByRole("button", { name: CONSENT_COPY.banner.accept })).toBeInTheDocument();
    expect(banner()).toHaveAttribute("inert");
    expect(document.cookie).not.toContain("smarthaus_consent=");
  });
});

describe("what does not wait for it", () => {
  it("the footer's Cookie preferences link, which opens the panel at once, ready to use", () => {
    render(shell());
    act(() => {
      window.dispatchEvent(new Event(OPEN_PREFERENCES_EVENT));
    });
    expect(screen.getByText("panel")).toBeInTheDocument();
    expect(arrival()).toBe("here");
    // And the clock that was running takes nothing back.
    wait(BANNER_DELAY_MS + BANNER_FADE_MS + BANNER_GUARD_MS);
    expect(arrival()).toBe("here");
    expect(screen.getByText("panel")).toBeInTheDocument();
  });

  it("the preferences page's own panel, there from the start, with no clock at all", () => {
    render(shell(true));
    expect(arrival()).toBe("here");
    expect(jest.getTimerCount()).toBe(0);
  });

  // Shivanshu, 2026-12-20: Clarity starts cookieless at idle, as it always has.
  it("Clarity, which hears there is no choice yet while the banner still waits", () => {
    render(shell());
    expect(arrival()).toBe("waiting");
    expect(applyClarity).toHaveBeenCalledWith({ ask: true, analytics: false });
  });
});
