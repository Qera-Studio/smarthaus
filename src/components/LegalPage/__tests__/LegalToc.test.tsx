import { render, screen } from "@testing-library/react";
import { stubBrowser, type FakeBrowser } from "../../../__tests__/helpers/browser";
import { LegalToc } from "../LegalToc";

/**
 * The rail's own scroll: when the list is taller than the rail, the marked
 * section is brought into it. jsdom lays nothing out, so the list's heights
 * are given, and scrollIntoView is a spy.
 */

const SECTIONS = [
  { id: "one", title: "One" },
  { id: "two", title: "Two" },
];

let browser: FakeBrowser;
let overflows = true;
const scrollIntoView = jest.fn();

beforeAll(() => {
  Object.defineProperty(HTMLOListElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => (overflows ? 800 : 400),
  });
  Object.defineProperty(HTMLOListElement.prototype, "clientHeight", {
    configurable: true,
    get: () => 400,
  });
  Element.prototype.scrollIntoView = scrollIntoView;
});

beforeEach(() => {
  browser = stubBrowser();
  overflows = true;
  scrollIntoView.mockClear();
  for (const { id, title } of SECTIONS) {
    const heading = document.createElement("h2");
    heading.id = id;
    heading.textContent = title;
    document.body.append(heading);
  }
});

afterEach(() => {
  for (const { id } of SECTIONS) document.getElementById(id)?.remove();
});

const draw = () => render(<LegalToc sections={SECTIONS} label="Policy sections" />);

describe("LegalToc's rail", () => {
  it("glides the marked section into a rail that scrolls", () => {
    draw();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "smooth" });
    // The one marked: jsdom has no scroll room, so the last section is.
    const marked = screen.getAllByRole("link").find((link) => link.dataset.active === "true");
    expect(marked).toBeDefined();
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(marked);
  });

  it("jumps instead under reduced motion, which an explicit smooth would override", () => {
    browser.reduced = true;
    draw();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "auto" });
    expect(scrollIntoView).not.toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "smooth" }),
    );
  });

  it("leaves a rail that fits alone, so it cannot nudge the page", () => {
    overflows = false;
    draw();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
