// What the consent shell tells the analytics besides the visitor's choice
// (lib/lead-events.ts): the page's language, and a press on any WhatsApp
// link. The events themselves are lead-events.test.ts; this is the wiring,
// which nothing else would notice going quiet.
import { fireEvent, render } from "@testing-library/react";
import { ConsentShell } from "../ConsentShell";
import { CONSENT_COPY } from "../../../../sanity/seed/consent-copy";

let mockPath = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));
jest.mock("../../../lib/clarity", () => ({ applyClarity: jest.fn() }));
jest.mock("../../../lib/ga4", () => ({ applyGa4: jest.fn() }));

const clarity = jest.fn();
const gtag = jest.fn();
const originalRO = window.ResizeObserver;

function shell(standalone = false) {
  return (
    <ConsentShell
      copy={CONSENT_COPY}
      intro={<p>intro</p>}
      panelIntro={<p>panel</p>}
      essential={<p>essential</p>}
      analytics={<p>analytics</p>}
      withdraw={<p>withdraw</p>}
      idPrefix={standalone ? "p" : "b"}
      standalone={standalone}
    />
  );
}

/** A WhatsApp link and an ordinary one, elsewhere on the page. */
function links() {
  const page = document.body.appendChild(document.createElement("main"));
  page.innerHTML =
    '<a href="https://wa.me/971501234567?text=Hi"><span>WhatsApp</span></a>' +
    '<a href="/pricing"><span>Pricing</span></a>';
  return {
    whatsapp: page.querySelector("a[href^='https://wa.me/'] span")!,
    other: page.querySelector("a[href='/pricing']")!,
  };
}

const presses = () => clarity.mock.calls.filter(([, name]) => name === "whatsapp_click").length;

beforeEach(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  mockPath = "/";
  clarity.mockReset();
  gtag.mockReset();
  window.clarity = clarity;
  window.gtag = gtag;
});

afterEach(() => {
  window.ResizeObserver = originalRO;
  delete window.clarity;
  delete window.gtag;
  document.body.replaceChildren();
});

describe("a press on a WhatsApp link", () => {
  it("is heard wherever the link sits, from the shell's one listener", () => {
    render(shell());
    fireEvent.click(links().whatsapp);
    expect(presses()).toBe(1);
    expect(gtag).toHaveBeenCalledWith("event", "whatsapp_click");
  });

  it("is the only press heard: other links and the page say nothing", () => {
    render(shell());
    const { other } = links();
    fireEvent.click(other);
    fireEvent.click(document.body);
    expect(presses()).toBe(0);
    expect(gtag).not.toHaveBeenCalled();
  });

  it("counts once on /cookie-preferences, where the panel's shell sits beside the banner's", () => {
    mockPath = "/cookie-preferences";
    render(
      <>
        {shell()}
        {shell(true)}
      </>,
    );
    fireEvent.click(links().whatsapp);
    expect(presses()).toBe(1);
  });

  it("stops being heard once the shell is gone", () => {
    const { unmount } = render(shell());
    unmount();
    fireEvent.click(links().whatsapp);
    expect(presses()).toBe(0);
  });
});

describe("the page's language, as a Clarity tag", () => {
  it("is English on an English page", () => {
    render(shell());
    expect(clarity).toHaveBeenCalledWith("set", "lang", "en");
  });

  it("is Arabic on an Arabic page, so a funnel can split the two", () => {
    mockPath = "/ar/pricing";
    render(shell());
    expect(clarity).toHaveBeenCalledWith("set", "lang", "ar");
  });

  it("follows the toggle to the other language without a reload", () => {
    const { rerender } = render(shell());
    mockPath = "/ar";
    rerender(shell());
    expect(clarity.mock.calls.filter(([key]) => key === "set").map(([, , value]) => value)).toEqual(
      ["en", "ar"],
    );
  });

  it("is not set twice by the panel's shell", () => {
    render(shell(true));
    expect(clarity).not.toHaveBeenCalledWith("set", "lang", expect.anything());
  });

  it("throws nothing when Clarity is not running", () => {
    delete window.clarity;
    expect(() => render(shell())).not.toThrow();
  });
});

describe("a press on an Ask your AI link", () => {
  function ask() {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<a href="https://claude.ai/new?q=x" data-ai-ask="claude"><img></a>',
    );
    return document.body.querySelector("[data-ai-ask] img")!;
  }

  it("is heard from the same listener, naming the assistant", () => {
    render(shell());
    fireEvent.click(ask());
    expect(clarity).toHaveBeenCalledWith("event", "ai_ask_click");
    expect(gtag).toHaveBeenCalledWith("event", "ai_ask_click", { assistant: "claude" });
    expect(presses()).toBe(0);
  });

  it("is not heard from a WhatsApp press or any other link", () => {
    render(shell());
    const { whatsapp, other } = links();
    fireEvent.click(whatsapp);
    fireEvent.click(other);
    expect(clarity).not.toHaveBeenCalledWith("event", "ai_ask_click");
  });
});
