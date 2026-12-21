import { screen, within } from "@testing-library/react";
import { lang } from "next/root-params";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { seedDoc } from "../../../../sanity/seed";
import { HOME_PAGE } from "../../../../sanity/seed/home-page";
import { renderServer } from "../../../__tests__/helpers/server";
import { altFor } from "../../../lib/picture-alt";
import { Bento, BENTO_DRAWINGS } from "../Bento";

/**
 * The six cards under the homepage's hardware (Shivanshu, 2026-12-21). What
 * fails silently: words that never reach the page, a digit read out beside the
 * title that already says it, a drawing with no words of its own, and the demo
 * going anywhere but the site visit page. How they look is the stylesheet's
 * (styles.test.ts) and the browser's (e2e/bento.spec.ts).
 */

const COPY = HOME_PAGE.bento;
const TITLES = [
  COPY.privacy.title,
  COPY.team.title,
  COPY.response.title,
  COPY.licence.title,
  COPY.lockIn.title,
  COPY.demo.title,
];
const section = () => screen.getByRole("region", { name: COPY.heading });
const cards = () => within(section()).getAllByRole("listitem");
const card = (title: string) => cards().find((item) => within(item).queryByText(title))!;

describe("Bento", () => {
  describe("in English", () => {
    beforeEach(async () => {
      await renderServer(<Bento />);
    });

    it("is a region named by one h2, which is read and not shown", () => {
      expect(section().tagName).toBe("SECTION");
      const headings = within(section()).getAllByRole("heading", { level: 2 });
      expect(headings).toHaveLength(1);
      expect(headings[0]).toHaveTextContent(COPY.heading);
      expect(headings[0]).toHaveClass("visually-hidden");
    });

    it("is one list of six cards, in the drawn order, each under an h3", () => {
      expect(within(section()).getAllByRole("list")).toHaveLength(1);
      expect(cards()).toHaveLength(6);
      const names = cards().map((item) => {
        const headings = within(item).getAllByRole("heading", { level: 3 });
        expect(headings).toHaveLength(1);
        return headings[0];
      });
      names.forEach((heading, at) => expect(heading).toHaveAccessibleName(TITLES[at]));
    });

    it("says every line the homepage document holds for it", () => {
      const lines = [COPY.privacy, COPY.team, COPY.response, COPY.licence, COPY.demo].map(
        ({ text }) => text,
      );
      for (const line of lines) expect(within(section()).getByText(line).tagName).toBe("P");
      expect(section().querySelectorAll("p")).toHaveLength(lines.length);
    });

    it("draws the figures and hides them: their titles say them in words", () => {
      for (const { figure, title } of [COPY.team, COPY.response]) {
        const drawn = within(section()).getByText(figure);
        expect(drawn.closest("[aria-hidden='true']")).not.toBeNull();
        expect(within(section()).getByText(title)).toHaveClass("visually-hidden");
      }
      // "team" stands beside the 1, and "One team" is what is read.
      expect(
        within(section()).getByText(COPY.team.word).closest("[aria-hidden='true']"),
      ).not.toBeNull();
    });

    it("draws the villa on the privacy card and the lock on No Lock-in, with words for both", () => {
      const drawn = [
        [COPY.privacy.title, "privacy.svg"],
        [COPY.lockIn.title, "encrypted-link.svg"],
      ] as const;
      expect(drawn.map(([, file]) => file)).toEqual(BENTO_DRAWINGS);
      for (const [title, file] of drawn) {
        const picture = within(card(title)).getByRole("img", { name: altFor(file) });
        expect(picture).toHaveAttribute("src", `/bento/${file}`);
        // Its size is in the HTML, so the card never jumps as it arrives.
        expect(Number(picture.getAttribute("width"))).toBeGreaterThan(0);
        expect(Number(picture.getAttribute("height"))).toBeGreaterThan(0);
        // Well below the first screen: never in the way of the hero.
        expect(picture).toHaveAttribute("loading", "lazy");
      }
      expect(within(section()).getAllByRole("img")).toHaveLength(2);
    });

    it("keeps each drawing in its file, out of the page's own elements", () => {
      expect(section().querySelector("svg")).toBeNull();
      expect(section().querySelectorAll("*").length).toBeLessThan(60);
      for (const file of [...BENTO_DRAWINGS, "sira.svg"]) {
        expect(existsSync(join(process.cwd(), "public/bento", file))).toBe(true);
      }
    });

    it("shows the SIRA emblem as decoration, with no picture and no link", () => {
      const licence = card(COPY.licence.title);
      expect(within(licence).queryByRole("img")).toBeNull();
      expect(within(licence).queryByRole("link")).toBeNull();
      expect(licence.innerHTML).not.toMatch(/sira\.svg|SSP/);
    });

    it("has one link, the demo's, to the site visit page", () => {
      const links = within(section()).getAllByRole("link");
      expect(links).toHaveLength(1);
      expect(links[0]).toHaveAccessibleName(COPY.demo.cta);
      expect(links[0]).toHaveAttribute("href", "/visit");
      expect(card(COPY.demo.title)).toContainElement(links[0]!);
    });

    it("marks the three dark cards, for the light ring, the cursor and the nav", () => {
      const dark = cards().map((item) => item.getAttribute("data-ground"));
      expect(dark).toEqual([null, "dark", "dark", "dark", null, null]);
    });

    it("comes in card by card with the homepage's scroll reveal", () => {
      for (const item of cards()) expect(item).toHaveAttribute("data-reveal", "");
      // The words come with their card, never on their own.
      expect(section().querySelectorAll("[data-reveal], [data-reveal-words]")).toHaveLength(6);
    });
  });

  describe("in Arabic", () => {
    beforeEach(async () => {
      jest.mocked(lang).mockResolvedValue("ar");
      await renderServer(<Bento />);
    });
    afterEach(() => {
      jest.mocked(lang).mockResolvedValue("en");
    });

    const arabic = async () => ((await seedDoc("homePage", "ar")) as typeof HOME_PAGE).bento;

    it("says every card in Arabic, its figures as they are in English", async () => {
      const copy = await arabic();
      const own = screen.getByRole("region", { name: copy.heading });
      const headings = within(own).getAllByRole("heading", { level: 3 });
      expect(headings).toHaveLength(6);
      expect(headings[0]).toHaveAccessibleName(copy.privacy.title);
      expect(headings[3]).toHaveAccessibleName(copy.licence.title);
      expect(copy.privacy.title).not.toBe(COPY.privacy.title);
      expect(within(own).getByText("1")).toBeInTheDocument();
      expect(within(own).getByText("08")).toBeInTheDocument();
    });

    it("describes both drawings and names the demo's link in Arabic", async () => {
      const copy = await arabic();
      for (const file of BENTO_DRAWINGS) {
        expect(altFor(file, "ar")).not.toBe(altFor(file));
        expect(screen.getByRole("img", { name: altFor(file, "ar") })).toBeInTheDocument();
      }
      // Its address is Arabic by the page's own path (e2e/bento.spec.ts).
      expect(screen.getByRole("link", { name: copy.demo.cta })).toBeInTheDocument();
    });
  });
});
