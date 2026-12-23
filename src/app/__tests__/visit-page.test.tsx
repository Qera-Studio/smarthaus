import SiteVisitPage from "../[lang]/visit/page";
import { renderServer } from "../../__tests__/helpers/server";

jest.mock("../[lang]/contact/actions", () => ({ submitVisit: jest.fn() }));

// The /visit page's own composition. The form, the sheets and the page's
// structured data have their own suites.
describe("the site-visit page", () => {
  // Shivanshu, 2026-12-20: "Move the process sheets to the visit page". The
  // form numbers its steps too, so the sheets have to read as something else:
  // a section of their own, after the form, under a heading of their own.
  it("has the form first, then how a job runs, as a section with its own heading", async () => {
    const { container: page } = await renderServer(<SiteVisitPage />);
    const form = page.querySelector("form")!;
    const sheets = page.querySelector("section[data-process]")!;
    expect(form.compareDocumentPosition(sheets) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sheets.contains(form)).toBe(false);
    // Beside the form's column, not in it: the sheets run to the screen's edges.
    expect(sheets.previousElementSibling!.contains(form)).toBe(true);
    expect(sheets.nextElementSibling).toBeNull();
    const heading = page.querySelector(`#${sheets.getAttribute("aria-labelledby")}`)!;
    expect(heading.tagName).toBe("H2");
    expect(heading).toHaveTextContent("How a job runs");
    expect(sheets.querySelectorAll("h3")).toHaveLength(6);
    expect(form.textContent).toContain("Step 1 of 4");
    expect(sheets.textContent).toContain("Step 01");
    expect(sheets.textContent).not.toMatch(/Step \d of \d/);
  });
});
