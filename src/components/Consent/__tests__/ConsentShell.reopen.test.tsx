// The two ways the banner comes back once a choice is on file: the footer's
// Cookie Preferences link, which opens the panel in place, and the
// development gate, which shows the banner on every reload so the thing being
// worked on can be looked at.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ConsentShell } from "../ConsentShell";
import {
  OPEN_PREFERENCES_EVENT,
  PREFERENCES_ROUTE,
  buildConsentRecord,
  serialiseConsentCookie,
} from "../../../lib/consent";
import { CONSENT_COPY } from "../../../../sanity/seed/consent-copy";

let path = "/";
jest.mock("next/navigation", () => ({ usePathname: () => path }));

const originalRO = window.ResizeObserver;
const env = process.env as Record<string, string | undefined>;
const originalEnv = env.NODE_ENV;

beforeEach(() => {
  path = "/";
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  document.cookie = serialiseConsentCookie(buildConsentRecord(false, "explicit"), {
    secure: false,
  });
});

afterEach(() => {
  window.ResizeObserver = originalRO;
  env.NODE_ENV = originalEnv;
  document.cookie = "smarthaus_consent=; max-age=0; path=/";
  document.body.replaceChildren();
});

const banner = () => (
  <ConsentShell
    copy={CONSENT_COPY}
    intro={<p>intro</p>}
    panelIntro={<p>panel</p>}
    essential={<p>essential</p>}
    analytics={<p>analytics</p>}
    withdraw={<p>withdraw</p>}
    idPrefix="o"
  />
);

describe("the footer's Cookie Preferences link, after a choice", () => {
  it("opens the panel, and Escape closes it back onto the link", async () => {
    const link = document.body.appendChild(document.createElement("button"));
    render(banner());
    await act(async () => {});
    expect(screen.queryByText("panel")).not.toBeInTheDocument();

    link.focus();
    act(() => {
      window.dispatchEvent(new Event(OPEN_PREFERENCES_EVENT));
    });
    expect(screen.getByText("panel")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: CONSENT_COPY.banner.accept })).toBeNull();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("panel")).not.toBeInTheDocument();
    expect(link).toHaveFocus();
  });

  it("is ignored on the preferences page, so the panel does not open on leaving it", async () => {
    path = PREFERENCES_ROUTE;
    const { rerender } = render(banner());
    await act(async () => {});
    act(() => {
      window.dispatchEvent(new Event(OPEN_PREFERENCES_EVENT));
    });

    path = "/";
    rerender(banner());
    expect(screen.queryByText("panel")).not.toBeInTheDocument();
  });
});

describe("in development", () => {
  it("shows the banner on every load, whatever is stored, and stores nothing", async () => {
    env.NODE_ENV = "development";
    const stored = document.cookie;
    render(banner());
    expect(await screen.findByRole("button", { name: CONSENT_COPY.banner.accept })).toBeVisible();
    expect(document.cookie).toBe(stored);
  });

  it("keeps it open when the tab regains focus", async () => {
    env.NODE_ENV = "development";
    render(banner());
    await screen.findByRole("button", { name: CONSENT_COPY.banner.accept });
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(screen.getByRole("button", { name: CONSENT_COPY.banner.accept })).toBeInTheDocument();
  });
});
