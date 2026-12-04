// The site-wide consent shell stands aside on the preferences page, which
// renders its own (standalone) copy: two would be two landmarks of one name.
// That page is built at /en/cookie-preferences and served under /ar too, and
// both must count as it (found 2026-12-04: axe's landmark-unique on the page).
import { render } from "@testing-library/react";
import { ConsentShell } from "../ConsentShell";
import { PREFERENCES_ROUTE } from "../../../lib/consent";
import { CONSENT_COPY } from "../../../../sanity/seed/consent-copy";

let mockPathname = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

const originalRO = window.ResizeObserver;

beforeEach(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  window.ResizeObserver = originalRO;
});

const site = () =>
  render(
    <ConsentShell
      copy={CONSENT_COPY}
      intro={<p>intro</p>}
      panelIntro={<p>panel</p>}
      essential={<p>essential</p>}
      analytics={<p>analytics</p>}
      withdraw={<p>withdraw</p>}
      idPrefix="s"
    />,
  ).container;

describe("the site-wide consent shell", () => {
  it.each([PREFERENCES_ROUTE, `/en${PREFERENCES_ROUTE}`, `/ar${PREFERENCES_ROUTE}`])(
    "renders nothing on the preferences page, at %s",
    (path) => {
      mockPathname = path;
      expect(site()).toBeEmptyDOMElement();
    },
  );

  it.each(["/", "/en", "/ar", "/privacy", "/ar/privacy"])("is there on %s", (path) => {
    mockPathname = path;
    expect(site()).not.toBeEmptyDOMElement();
  });
});
