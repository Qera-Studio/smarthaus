import Home from "../[lang]/page";
import { renderServer } from "../../__tests__/helpers/server";
import { HOME_PAGE } from "../../../sanity/seed/home-page";
import { getPosts } from "../../sanity/content";

/**
 * The homepage is an ordered list of sections, and the order is the argument:
 * what the house is made of, how it gets installed,
 * what it costs, then how to reach us. Each
 * section has its own suite; this one only holds the sequence.
 *
 * Every section is stubbed to a marker. The real ones pull in WebGL, scroll
 * timelines and observers that jsdom cannot run, and none of that is what is
 * under test here.
 */

// A function declaration, not a const: jest.mock is hoisted above every other
// statement, and only a hoisted declaration is initialised by the time the
// factories run. The `mock` prefix is what jest allows a factory to reference.
function mockSection(name: string) {
  function Section() {
    return <div data-section={name} />;
  }
  return Section;
}

jest.mock("../../components/HomeHero", () => ({ HomeHero: mockSection("hero") }));
jest.mock("../../components/Stats", () => ({ Stats: mockSection("stats") }));
jest.mock("../../components/Connectivity", () => ({
  Connectivity: mockSection("connectivity"),
}));
jest.mock("../../components/Hardware", () => ({ Hardware: mockSection("hardware") }));
jest.mock("../../components/Bento", () => ({ Bento: mockSection("bento") }));
jest.mock("../../components/ProcessCards", () => ({ ProcessCards: mockSection("process-cards") }));
// Not on this page since 2026-12-20 (Shivanshu): it is /visit's. Stubbed so
// that bringing it back shows in the order below.
jest.mock("../../components/Process", () => ({ Process: mockSection("process") }));
jest.mock("../../components/Pricing", () => ({ Pricing: mockSection("pricing") }));
jest.mock("../../components/Care", () => ({ Care: mockSection("care") }));
// In place of the short enquiry form (Shivanshu, 2026-12-21).
jest.mock("../../components/ContactCard", () => ({ ContactCard: mockSection("contact-card") }));
// The stand-in remembers what it is handed: the heading and the articles.
const mockArticles: { heading: string; posts: { slug: string }[] }[] = [];
jest.mock("../../components/Blog", () => ({
  RELATED: 3,
  RelatedArticles: function RelatedArticles(props: { heading: string; posts: { slug: string }[] }) {
    mockArticles.push(props);
    return <div data-section="articles" />;
  },
}));

const order = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("[data-section]")).map((el) =>
    el.getAttribute("data-section"),
  );

// ScrollReveal reads these, which jsdom does not have; its own tests cover it.
beforeAll(async () => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: true }),
  });
});

describe("Home page", () => {
  it("renders every section once, in the planned order", async () => {
    const { container } = await renderServer(<Home />);
    expect(order(container)).toEqual([
      "hero",
      "stats",
      // The standards under the figures (Shivanshu, 2026-11-16).
      "connectivity",
      // The three process cards above the hardware (Shivanshu, 2026-12-20).
      "process-cards",
      "hardware",
      // The six cards under the hardware (Shivanshu, 2026-12-21).
      "bento",
      "care",
      "pricing",
      "contact-card",
      "articles",
    ]);
  });

  it("puts the care packages directly above the pricing", async () => {
    // Back on 2026-11-04, at Shivanshu's call, without prices. Off the page
    // from 2026-10-02.
    const { container } = await renderServer(<Home />);
    const sections = order(container);
    expect(sections.indexOf("pricing")).toBe(sections.indexOf("care") + 1);
    expect(sections.indexOf("care")).toBe(sections.indexOf("bento") + 1);
  });

  it("leaves the partner cards off the page", async () => {
    // Unmounted 2026-11-14 at Shivanshu's call: TIS and Fibaro are in the
    // hero's rail of makers' marks now. The component and its content are kept
    // in src/components/Partners; this fails if it comes back by accident.
    const { container } = await renderServer(<Home />);
    expect(order(container)).not.toContain("partners");
  });

  it("puts the figures directly after the hero, then the standards, then the process cards", async () => {
    // 2026-11-14, at Shivanshu's call: "The work so far" above the hardware
    // carousel. From 2026-11-04 the hardware came first. 2026-11-16: the
    // standards section goes between the figures and the hardware.
    const { container } = await renderServer(<Home />);
    const sections = order(container);
    expect(sections.indexOf("stats")).toBe(sections.indexOf("hero") + 1);
    expect(sections.indexOf("connectivity")).toBe(sections.indexOf("stats") + 1);
    expect(sections.indexOf("process-cards")).toBe(sections.indexOf("connectivity") + 1);
    expect(sections.indexOf("hardware")).toBe(sections.indexOf("process-cards") + 1);
  });

  it("puts the six cards directly after the hardware", async () => {
    const { container } = await renderServer(<Home />);
    const sections = order(container);
    expect(sections.indexOf("bento")).toBe(sections.indexOf("hardware") + 1);
  });

  it("keeps the articles last, directly above the footer, under the contact card", async () => {
    // Shivanshu, 2026-11-20: the articles last, as on a solution page.
    const { container } = await renderServer(<Home />);
    expect(order(container).slice(-2)).toEqual(["contact-card", "articles"]);
  });

  it("hands the articles the three newest, under the homepage's own heading", async () => {
    mockArticles.length = 0;
    await renderServer(<Home />);
    const posts = (await getPosts()).slice(0, 3);
    expect(posts.map((post) => post.slug)).toEqual([
      "garage-doors-and-gates",
      "home-automation-cost-dubai",
      "room-control-systems",
    ]);
    expect(mockArticles).toEqual([
      { heading: HOME_PAGE.articlesHeading, posts, standalone: true, locale: "en" },
    ]);
  });

  it("adds no wrapper of its own around the sections", async () => {
    // The layout's <main> is the parent every section styles against, so a
    // wrapper here would break that without failing anything else.
    const { container } = await renderServer(<Home />);
    const markers = container.querySelectorAll("[data-section]");
    markers.forEach((el) => expect(el.parentElement).toBe(container));
  });
});
