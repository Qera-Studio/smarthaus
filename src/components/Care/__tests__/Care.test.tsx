import { screen } from "@testing-library/react";

import { Care } from "../Care";
import { renderServer } from "../../../__tests__/helpers/server";

// A support SLA is a claim under the capability audit (docs/project-guide.md), not ordinary copy.
describe("Care packages", () => {
  let container: HTMLElement;
  beforeEach(async () => {
    ({ container } = await renderServer(<Care />));
  });

  it("opens on reassurance, not on a breakdown", async () => {
    // "Friday, 9:14pm. The gate won't open." until 2026-10-02, when Shivanshu asked for something
    // easing and direct: leading with a failure frightened the reader it was meant to settle.
    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent("Looked after, long after installation");
    expect(heading.textContent).not.toMatch(/won.t|broken|fail|\d+:\d+/i);
  });

  it("gives each package its own description", async () => {
    // It shipped with both cards' text identical, which read as a placeholder.
    const descriptions = screen
      .getAllByRole("listitem")
      .map((li) => li.querySelector("p")?.textContent?.trim());

    expect(descriptions).toHaveLength(2);
    expect(descriptions[0]).not.toBe(descriptions[1]);
    expect(descriptions.every((d) => d && d.length > 0)).toBe(true);
  });

  it("prints the confirmed six-hour response window plainly, with no pending note", async () => {
    // Confirmed by Shivanshu on 2026-09-28. faq.ts "support-response" states
    // the same figure; the two move together.
    expect(screen.getByText(/within 6 hours, seven days a week/)).toBeInTheDocument();
    expect(screen.queryByText(/to be confirmed/i)).toBeNull();
    expect(screen.queryByText(/pending/i)).toBeNull();
  });

  it("shows no prices, at the client's request", async () => {
    expect(container.textContent).not.toMatch(/AED|\/year|\d,\d{3}/);
    expect(screen.getAllByRole("heading", { level: 4 }).map((h) => h.textContent)).toEqual([
      "Standard Care",
      "Premium Care",
    ]);
  });

  it("renders no raw braces to the reader", async () => {
    // A brace is a render-time marker: one on the page quotes a figure back as "within {4} hours".
    expect(container.textContent).not.toMatch(/[{}]/);
  });

  it("uses no em dashes in the copy", async () => {
    // The site-wide copy rule, here as well as in e2e so it fails before a build.
    expect(container.textContent).not.toMatch(/—/);
  });
});
