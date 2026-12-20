import { screen, within } from "@testing-library/react";

import { HOME_PAGE } from "../../../../sanity/seed/home-page";
import { renderServer } from "../../../__tests__/helpers/server";
import { getDoc } from "../../../sanity/fetch";
import { Hardware } from "../Hardware";

const ITEMS = HOME_PAGE.hardware.items;

/**
 * The section as the server sends it: the heading and its line, and a native
 * `<details>` for each of the eight systems, the first one open. jsdom hides
 * nothing in a shut row and lays nothing out, so what shows, where the picture
 * stands and one row shutting another are e2e/hardware.spec.ts's.
 */

// The island watches for the section to come near and asks after reduced
// motion, neither of which jsdom can say.
beforeAll(() => {
  window.IntersectionObserver = jest.fn(() => ({
    observe: jest.fn(),
    disconnect: jest.fn(),
  })) as unknown as typeof IntersectionObserver;
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })) as unknown as typeof window.matchMedia;
});

const rows = () => [...document.querySelectorAll<HTMLDetailsElement>("details")];

describe("Hardware section", () => {
  it("names the section by its h2", async () => {
    await renderServer(<Hardware />);
    const heading = screen.getByRole("heading", { level: 2, name: "One stop, full house" });
    expect(screen.getByRole("region", { name: "One stop, full house" })).toContainElement(heading);
  });

  it("says what is installed and who looks after it, in plain words", async () => {
    // Rewritten 2026-10-02 to read more naturally. The old lead opened on
    // "five apps, four installers", a figure nobody had sourced, and the
    // Figma frame the rows come from still carries it.
    await renderServer(<Hardware />);
    expect(
      screen.getByText(
        "Cameras, locks, lighting, climate and sound on one system. The team that installs it is the team you call when something needs attention.",
      ),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/five apps|four installers/);
  });

  it("gives every system a row, in content order, its name an h3 inside the summary", async () => {
    await renderServer(<Hardware />);
    expect(rows()).toHaveLength(8);
    expect(rows().map((row) => row.querySelector(":scope > summary > h3")?.textContent)).toEqual(
      ITEMS.map((item) => item.title),
    );
  });

  it("opens the first row in the HTML and no other, so there is a picture without a script", async () => {
    await renderServer(<Hardware />);
    expect(rows().map((row) => row.open)).toEqual(ITEMS.map((_, i) => i === 0));
  });

  it("names the rows as one group, so the browser keeps one open at a time", async () => {
    await renderServer(<Hardware />);
    expect(new Set(rows().map((row) => row.getAttribute("name")))).toEqual(new Set(["hardware"]));
  });

  it("holds each system's words, its link and its picture in its own row", async () => {
    await renderServer(<Hardware />);
    rows().forEach((row, i) => {
      const item = ITEMS[i]!;
      const inside = within(row);
      expect(inside.getByText(item.description)).toBeInTheDocument();
      expect(inside.getByRole("link", { name: item.cta })).toHaveAttribute("href", item.href);
      expect(inside.getAllByRole("img")).toEqual([inside.getByAltText(item.image.alt)]);
    });
  });

  it("puts the picture after the words, where a phone shows it", async () => {
    await renderServer(<Hardware />);
    for (const row of rows()) {
      const link = row.querySelector("a")!;
      const picture = row.querySelector("img")!;
      expect(link.compareDocumentPosition(picture)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
  });

  it("asks for no picture up front: React preloads an eager one in the head", async () => {
    await renderServer(<Hardware />);
    for (const picture of document.querySelectorAll("img")) {
      expect(picture).toHaveAttribute("loading", "lazy");
      expect(picture).not.toHaveAttribute("fetchpriority");
    }
  });

  it("shows no button on a system without a page, and keeps the rest of its row", async () => {
    const pageless = { ...ITEMS[0]!, href: undefined };
    jest.mocked(getDoc).mockResolvedValueOnce({
      ...HOME_PAGE,
      hardware: { ...HOME_PAGE.hardware, items: [pageless, ITEMS[1]!] },
    } as never);
    await renderServer(<Hardware />);
    const [first, second] = rows();
    expect(within(first!).queryByRole("link")).toBeNull();
    expect(within(first!).getByText(pageless.description)).toBeInTheDocument();
    expect(within(second!).getByRole("link")).toBeInTheDocument();
  });

  it("has nothing left of the carousel: no tabs and no arrows, only the pause", async () => {
    await renderServer(<Hardware />);
    for (const role of ["tablist", "tab", "tabpanel"]) {
      expect(screen.queryAllByRole(role)).toEqual([]);
    }
    expect(screen.getByRole("button")).toHaveAccessibleName("Pause automatic advance");
  });
});
