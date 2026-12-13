import { render, screen } from "@testing-library/react";
import { renderServer } from "../../../__tests__/helpers/server";
import { stubBrowser } from "../../../__tests__/helpers/browser";
import { getDoc } from "../../../sanity/fetch";
import type { LegalDocument } from "../../../sanity/types";
import { LEGAL } from "../../../../sanity/seed/legal";
import { LegalDocumentPage } from "../LegalDocumentPage";
import { LegalPage } from "../LegalPage";
import { LegalTable } from "../LegalTable";

/**
 * The legal shell's optional parts: what it prints when a document has no
 * date, is out of search, has no last-updated line, or a table has no caption.
 * The full documents are asserted in src/app/__tests__/legal-pages.test.tsx.
 */

const seed = jest.requireActual("../../../../sanity/seed") as {
  seedDoc: (id: string, locale?: string) => object;
};

beforeEach(() => {
  stubBrowser();
});

afterEach(() => {
  jest
    .mocked(getDoc)
    .mockImplementation(async (id: string, locale?: string) => seed.seedDoc(id, locale));
});

describe("LegalDocumentPage", () => {
  it("labels a draft with no date by its label alone, and keeps it out of structured data", async () => {
    const draft: LegalDocument = {
      ...LEGAL.privacy,
      updated: undefined,
      status: "draft",
      updatedLabel: "Draft, not yet effective",
      seo: { ...LEGAL.privacy.seo, index: false },
    };
    jest
      .mocked(getDoc)
      .mockImplementation(async (id: string, locale?: string) =>
        id === "legal-privacy" ? draft : seed.seedDoc(id, locale),
      );
    const { container } = await renderServer(<LegalDocumentPage name="privacy" path="/privacy" />);
    expect(screen.getByText("Last updated").nextElementSibling).toHaveTextContent(
      /^Draft, not yet effective$/,
    );
    expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
  });
});

describe("LegalPage", () => {
  it("prints the version alone when there is no last-updated line", async () => {
    await renderServer(
      <LegalPage title="Terms" standfirst="What governs use." version="2.0.0" sections={[]}>
        <p>Body.</p>
      </LegalPage>,
    );
    expect(screen.getByText("Version").nextElementSibling).toHaveTextContent("2.0.0");
    expect(screen.queryByText("Last updated")).toBeNull();
  });
});

describe("LegalTable", () => {
  it("names an uncaptioned table's scroll stop generically, with no empty caption", () => {
    render(
      <LegalTable>
        <tbody>
          <tr>
            <td>Cell</td>
          </tr>
        </tbody>
      </LegalTable>,
    );
    expect(screen.getByRole("group", { name: "Scrollable table" })).toHaveAttribute(
      "tabindex",
      "0",
    );
    expect(screen.getByRole("table").querySelector("caption")).toBeNull();
  });
});
