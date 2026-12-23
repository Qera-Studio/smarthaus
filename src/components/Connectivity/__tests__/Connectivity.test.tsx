import { screen, within } from "@testing-library/react";

import { HOME_PAGE } from "../../../../sanity/seed/home-page";
import { renderServer } from "../../../__tests__/helpers/server";
import { Connectivity } from "../Connectivity";
import { PROTOCOLS, PROTOCOLS_LABEL } from "../protocols";

// Figma 4914:839, 2026-11-16. The ground is the stylesheet's (styles.test.ts).

const COPY = HOME_PAGE.connectivity;
const section = () => screen.getByRole("region", { name: COPY.heading });

beforeAll(() => {
  // ScrollReveal is not mounted: Words and the reveal attributes must render without it.
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: false }),
  });
});

describe("Connectivity", () => {
  beforeEach(async () => {
    await renderServer(<Connectivity />);
  });

  it("is a region named by its h2, on a dark ground", async () => {
    expect(section().tagName).toBe("SECTION");
    expect(section()).toHaveAttribute("data-ground", "dark");
    const heading = within(section()).getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent(COPY.heading);
    expect(heading).toHaveAttribute("id", "connectivity");
  });

  it("reads the copy from the homepage document", async () => {
    expect(within(section()).getByText(COPY.lead).tagName).toBe("P");
  });

  // The homepage had eight site-visit buttons (2026-12-12): not this one.
  it("carries no button or link", async () => {
    expect(within(section()).queryByRole("link")).toBeNull();
    expect(within(section()).queryByRole("button")).toBeNull();
  });

  it("reveals the heading word by word and the rest with it, as the homepage's do", async () => {
    const heading = within(section()).getByRole("heading", { level: 2 });
    expect(heading).toHaveAttribute("data-reveal-words");
    expect(heading.querySelectorAll("span")).toHaveLength(COPY.heading.split(" ").length);
    expect(within(section()).getByText(COPY.lead)).toHaveAttribute("data-reveal");
  });

  describe("the marks", () => {
    const marks = () => within(section()).getByRole("list", { name: PROTOCOLS_LABEL });

    it("are one named list, in the drawn order", async () => {
      expect(
        within(marks())
          .getAllByRole("img")
          .map((img) => img.getAttribute("alt")),
      ).toEqual(PROTOCOLS.map((p) => p.name));
    });

    it("are each file at its own size, loaded as it comes near", async () => {
      within(marks())
        .getAllByRole("img")
        .forEach((img, i) => {
          const protocol = PROTOCOLS[i]!;
          expect(img).toHaveAttribute("src", `/landing/connectivity/${protocol.logo}`);
          expect(img).toHaveAttribute("width", String(protocol.width));
          expect(img).toHaveAttribute("height", String(protocol.height));
          expect(img).toHaveAttribute("loading", "lazy");
        });
    });

    it("are not hidden from a screen reader", async () => {
      expect(marks().closest("[aria-hidden]")).toBeNull();
    });
  });
});
