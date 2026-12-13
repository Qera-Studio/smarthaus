import type { Metadata } from "next";
import { screen } from "@testing-library/react";

import { FAQ_PAGE } from "../../../../../sanity/seed/faq-page";
import FaqPage, { generateMetadata } from "../page";
import { isFaqPublishable } from "../../../../sanity/content";
import { getDoc } from "../../../../sanity/fetch";
import { renderServer } from "../../../../__tests__/helpers/server";

// The page's metadata is built from its document in Sanity; the seed stands in.
let metadata: Metadata;
beforeAll(async () => {
  metadata = await generateMetadata();
});

const FAQ_CATEGORIES = FAQ_PAGE.categories;

/**
 * /faq was a launch-gate page: it shipped noindex and without FAQPage schema
 * while any answer held a `pending` note. Every answer was confirmed on
 * 2026-11-19 (Shivanshu), so it is in search with its schema; a pending note
 * would still take both away (isFaqPublishable). This suite holds the page to
 * that, and to its rail and headings reading one array. The answers
 * themselves are FaqAccordion's and faq.test.ts's.
 */

// The `mock` prefix is what jest allows a hoisted factory to reference.
// The real FaqSchema renders; the spy only records what it was handed.
const mockSchema = jest.fn();
jest.mock("../../../../components/Faq", () => {
  const actual = jest.requireActual("../../../../components/Faq");
  return {
    ...actual,
    FaqSchema: (props: Parameters<typeof actual.FaqSchema>[0]) => {
      mockSchema(props);
      return actual.FaqSchema(props);
    },
  };
});

// The ToC rail tracks the active section with an IntersectionObserver, which
// jsdom lacks. The rail's behaviour is LegalToc's own suite; it only has to
// mount here.
beforeAll(async () => {
  window.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
});

describe("/faq", () => {
  beforeEach(() => mockSchema.mockClear());

  it("is in search now that every answer is confirmed", async () => {
    expect(FAQ_CATEGORIES.flatMap((c) => c.entries).filter((e) => e.pending)).toEqual([]);
    expect(metadata.robots).toMatchObject({ index: true });
  });

  it("would leave search again if a pending note came back, or the switch went off", () => {
    const [first, ...rest] = FAQ_CATEGORIES;
    const noted = {
      ...FAQ_PAGE,
      categories: [
        { ...first!, entries: [{ ...first!.entries[0]!, pending: "to confirm" }] },
        ...rest,
      ],
    };
    expect(isFaqPublishable(FAQ_PAGE)).toBe(true);
    expect(isFaqPublishable(noted)).toBe(false);
    expect(isFaqPublishable({ ...FAQ_PAGE, seo: { ...FAQ_PAGE.seo, index: false } })).toBe(false);
  });

  /**
   * In search, so it carries its page and breadcrumb schema, and a FAQPage of
   * the questions ticked for it: all forty are about 11.5 KB against SEO
   * System §9's 4 KB (2026-12-04).
   */
  it("emits its page schema and a FAQPage of the ticked questions, within 4 KB", async () => {
    const { container } = await renderServer(<FaqPage />);
    const ticked = FAQ_CATEGORIES.flatMap((c) => c.entries).filter((e) => e.structured);
    expect(ticked.length).toBeGreaterThan(0);
    const json = [...container.querySelectorAll('script[type="application/ld+json"]')]
      .map((el) => el.textContent)
      .join("");
    expect(json).toContain('"WebPage"');
    expect(json).toContain('"BreadcrumbList"');
    const faq = JSON.parse(
      [...container.querySelectorAll('script[type="application/ld+json"]')]
        .map((el) => el.textContent ?? "")
        .find((text) => text.includes('"FAQPage"'))!,
    ) as { mainEntity: { name: string }[] };
    expect(faq.mainEntity.map((q) => q.name)).toEqual(ticked.map((e) => e.question));
    // The layout's site graph is outside this render: metadata.spec.ts adds it.
    expect(json.length).toBeLessThan(4096 - 1488);
  });

  it("hands FaqSchema only the categories with a ticked question", async () => {
    await renderServer(<FaqPage />);
    const { categories } = mockSchema.mock.calls[0]![0] as {
      categories: { entries: { structured?: boolean }[] }[];
    };
    for (const category of categories) {
      expect(category.entries.length).toBeGreaterThan(0);
      expect(category.entries.every((e) => e.structured)).toBe(true);
    }
  });

  it("emits no FAQPage when no question is ticked", async () => {
    const seed = jest.requireActual("../../../../../sanity/seed") as {
      seedDoc: (id: string) => object;
    };
    jest.mocked(getDoc).mockImplementation(async (id: string) =>
      id === "faqPage"
        ? {
            ...FAQ_PAGE,
            categories: FAQ_CATEGORIES.map((c) => ({
              ...c,
              entries: c.entries.map((e) => ({ ...e, structured: false })),
            })),
          }
        : seed.seedDoc(id),
    );
    try {
      const { container } = await renderServer(<FaqPage />);
      expect(mockSchema).not.toHaveBeenCalled();
      expect(container.innerHTML).not.toContain('"FAQPage"');
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });

  it("emits no schema at all while an answer holds a pending note, ticked ones included", async () => {
    const seed = jest.requireActual("../../../../../sanity/seed") as {
      seedDoc: (id: string) => object;
    };
    const [first, ...rest] = FAQ_CATEGORIES;
    jest.mocked(getDoc).mockImplementation(async (id: string) =>
      id === "faqPage"
        ? {
            ...FAQ_PAGE,
            categories: [
              {
                ...first!,
                entries: [{ ...first!.entries[0]!, structured: true, pending: "to confirm" }],
              },
              ...rest,
            ],
          }
        : seed.seedDoc(id),
    );
    try {
      const { container } = await renderServer(<FaqPage />);
      expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
      expect(mockSchema).not.toHaveBeenCalled();
      expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });

  it("fails the build when the ticked questions outgrow the budget", async () => {
    const seed = jest.requireActual("../../../../../sanity/seed") as {
      seedDoc: (id: string) => object;
    };
    jest.mocked(getDoc).mockImplementation(async (id: string) =>
      id === "faqPage"
        ? {
            ...FAQ_PAGE,
            categories: FAQ_CATEGORIES.map((c) => ({
              ...c,
              entries: c.entries.map((e) => ({ ...e, structured: true })),
            })),
          }
        : seed.seedDoc(id),
    );
    try {
      await expect(renderServer(<FaqPage />)).rejects.toThrow(/FAQPage come to \d+ characters/);
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });

  it("has one h1, the page title", async () => {
    await renderServer(<FaqPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Frequently asked questions",
    );
  });

  it("titles a section for every category, from the same array as the rail", async () => {
    await renderServer(<FaqPage />);
    for (const category of FAQ_CATEGORIES) {
      expect(screen.getAllByText(category.title).length).toBeGreaterThan(0);
      expect(document.getElementById(category.id)).not.toBeNull();
    }
  });

  it("renders every question in the content", async () => {
    await renderServer(<FaqPage />);
    const questions = FAQ_CATEGORIES.flatMap((c) => c.entries);
    expect(document.querySelectorAll("details")).toHaveLength(questions.length);
  });

  it("sends anyone whose question is missing to the contact page, twice", async () => {
    await renderServer(<FaqPage />);
    expect(screen.getByRole("link", { name: "ask it directly" })).toHaveAttribute(
      "href",
      "/contact",
    );
    expect(screen.getByRole("link", { name: "Contact us" })).toHaveAttribute("href", "/contact");
  });
});
