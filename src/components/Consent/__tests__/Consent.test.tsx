// The server half of the consent controls, in its standalone placement on
// /cookie-preferences: the page brings the h1, and the banner's instance is on
// the same page, so the headings and the ids are this placement's own.
import { screen } from "@testing-library/react";
import { Consent } from "../Consent";
import { CONSENT_COPY } from "../../../../sanity/seed/consent-copy";
import { renderServer } from "../../../__tests__/helpers/server";

jest.mock("next/navigation", () => ({ usePathname: () => "/cookie-preferences" }));

const { prefs } = CONSENT_COPY;

describe("Consent, standalone", () => {
  it("heads its rows h2, under the page's own h1, and adds no panel heading", async () => {
    await renderServer(<Consent standalone />);
    expect(screen.getAllByRole("heading").map((h) => [h.tagName, h.textContent])).toEqual([
      ["H2", prefs.analytics.label],
      ["H2", prefs.essential.label],
    ]);
  });

  it("labels its switches by ids apart from the banner's, which shares the page", async () => {
    await renderServer(<Consent standalone />);
    expect(screen.getByRole("switch", { name: prefs.analytics.label })).toHaveAttribute(
      "aria-labelledby",
      "consent-page-analytics-label",
    );
    expect(screen.getByRole("switch", { name: prefs.essential.label })).toHaveAttribute(
      "aria-labelledby",
      "consent-page-essential-label",
    );
  });
});
