import { screen, within } from "@testing-library/react";

import { renderServer } from "../../../__tests__/helpers/server";
import { ContactCard } from "../ContactCard";

/**
 * The card in place of the short enquiry form (Shivanshu, 2026-12-21). What
 * fails silently here is where the two buttons go: "Book a site visit" is
 * always /visit and "Contact us" always /contact, in the page's language.
 * e2e/contact-card.spec.ts measures it drawn.
 */

const { lang } = jest.requireMock<{ lang: jest.Mock }>("next/root-params");
const draw = () => renderServer(<ContactCard title="Plan your cameras with us" text="Ask us." />);
const card = () => screen.getByRole("region", { name: "Plan your cameras with us" });

describe("ContactCard", () => {
  it("is a section named by its own h2, with the line under it", async () => {
    await draw();
    const heading = within(card()).getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent("Plan your cameras with us");
    expect(heading.nextElementSibling).toHaveTextContent("Ask us.");
  });

  // Nav/ground.ts finds it by this. Its ink stays dark, so it is not one of the
  // sections that say data-ground="dark" and take the light ring and cursor.
  it("is marked for the bar, which turns light over it, and not as a dark section", async () => {
    await draw();
    expect(card()).toHaveAttribute("data-contact-card");
    expect(card()).not.toHaveAttribute("data-ground");
  });

  it("offers the site visit, outlined, then contact, solid", async () => {
    await draw();
    const links = within(card()).getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href"), a.dataset.variant])).toEqual([
      ["Book a site visit", "/visit", "outline"],
      ["Contact us", "/contact", "solid"],
    ]);
    links.forEach((a) => expect(a).toHaveAttribute("data-size", "sm"));
  });

  it("says both in Arabic on an Arabic page", async () => {
    lang.mockResolvedValue("ar");
    try {
      await draw();
      const links = within(card()).getAllByRole("link");
      expect(links.map((a) => a.textContent)).toEqual(["احجز زيارة معاينة", "تواصل معنا"]);
    } finally {
      lang.mockResolvedValue("en");
    }
  });

  it("asks for nothing itself: the forms are the two pages'", async () => {
    const { container } = await draw();
    expect(container.querySelector("form, input, textarea, button")).toBeNull();
  });

  it("waits for the scroll with its heading and its line, never its buttons", async () => {
    const { container } = await draw();
    const waiting = Array.from(container.querySelectorAll("[data-reveal]"), (el) => el.tagName);
    expect(waiting).toEqual(["H2", "P"]);
  });
});
