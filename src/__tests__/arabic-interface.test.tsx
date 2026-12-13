// The site's frame on an Arabic page (2.1.0): the nav, the contact bar, the
// footer, an article's card and the Works With sentence. What can go wrong is
// quiet: a label left in English, a link that drops the visitor back into the
// English site, a time or a date in the other language's form. The English
// suites beside each component hold the English; this holds the Arabic.
import { render, screen, within } from "@testing-library/react";
import { lang } from "next/root-params";
import { SITE_SETTINGS } from "../../sanity/seed/site-settings";
import { POSTS } from "../../sanity/seed/blog";
import { AnnouncementBar } from "../components/AnnouncementBar/AnnouncementBar";
import { ArticleCard, summary } from "../components/Blog/ArticleCard";
import { Footer } from "../components/Footer/Footer";
import { Nav } from "../components/Nav/Nav";
import { pairsSentence } from "../components/WorksWith/WorksWith";
import { ui } from "../content/ui";
import { claimProblem } from "../sanity/claims";
import { renderServer } from "./helpers/server";

let mockPathname = "/ar";
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn() }),
}));

// NavShell lays out the slots Nav fills; its own suite covers its states.
jest.mock("../components/Nav/NavShell", () => ({
  NavShell: (slots: Record<string, React.ReactNode>) => (
    <div>
      {Object.entries(slots).map(([name, node]) => (
        <div key={name} data-slot={name}>
          {node}
        </div>
      ))}
    </div>
  ),
}));

const t = ui("ar");
const ARABIC = /[؀-ۿ]/;

beforeEach(() => {
  jest.mocked(lang).mockResolvedValue("ar");
  mockPathname = "/ar";
});

afterEach(() => {
  jest.mocked(lang).mockResolvedValue("en");
});

/**
 * Every link to another page of this site in the page's own language: not a
 * file, and not the toggle, whose hrefLang says it goes to the other one.
 */
const internalLinks = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLAnchorElement>("a[href^='/']:not([hreflang])")).filter(
    (link) => !/\.[a-z0-9]+$/i.test(link.getAttribute("href")!.split(/[?#]/)[0]!),
  );

describe("the nav on an Arabic page", () => {
  it("names the logo's link in Arabic and takes it to the Arabic homepage", async () => {
    const { container } = await renderServer(<Nav />);
    const home = within(container).getAllByRole("link", { name: t.logoHome })[0]!;
    expect(home).toHaveAttribute("href", "/ar");
  });

  it("labels the bar's items in Arabic", async () => {
    const { container } = await renderServer(<Nav />);
    for (const label of Object.values(t.navLinks)) {
      expect(
        within(container).getAllByRole(label === t.navLinks["/solutions"] ? "button" : "link", {
          name: label,
        }).length,
      ).toBeGreaterThan(0);
    }
  });

  it("keeps every page it links to in Arabic", async () => {
    const { container } = await renderServer(<Nav />);
    const links = internalLinks(container);
    expect(links.length).toBeGreaterThan(5);
    for (const link of links) expect(link.getAttribute("href")).toMatch(/^\/ar(\/|$|[?#])/);
  });

  it("asks for the site visit in Arabic", async () => {
    const { container } = await renderServer(<Nav />);
    expect(within(container).getAllByRole("link", { name: t.bookVisit })[0]).toHaveAttribute(
      "href",
      "/ar/contact",
    );
  });
});

describe("the contact bar on an Arabic page", () => {
  it("is named in Arabic", async () => {
    await renderServer(<AnnouncementBar />);
    expect(screen.getByRole("complementary", { name: t.contactBar })).toBeInTheDocument();
  });

  it("dials and writes to the same number and address as the English", async () => {
    const { container } = await renderServer(<AnnouncementBar />);
    expect(
      container.querySelector(`a[href="tel:${SITE_SETTINGS.contact.phoneE164}"]`),
    ).not.toBeNull();
    expect(
      container.querySelector(`a[href="mailto:${SITE_SETTINGS.contact.email}"]`),
    ).not.toBeNull();
  });

  it("writes the WhatsApp message in Arabic, about the Arabic page", async () => {
    mockPathname = "/ar/pricing";
    const { container } = await renderServer(<AnnouncementBar />);
    const link = container.querySelector<HTMLAnchorElement>("a[href^='https://wa.me/']")!;
    expect(new URL(link.href).searchParams.get("text")).toBe(
      t.pageMessage("https://smarthaus.ae/ar/pricing"),
    );
  });
});

describe("the language toggle on an Arabic page", () => {
  it.each([
    ["contact bar", () => renderServer(<AnnouncementBar />)],
    ["footer", () => renderServer(<Footer />)],
  ])("is in the %s, offering this page in English", async (_, draw) => {
    mockPathname = "/ar/pricing";
    await draw();
    const toggle = screen.getByRole("link", { name: "English" });
    expect(toggle).toHaveAttribute("href", "/pricing");
    expect(toggle).toHaveAttribute("lang", "en");
  });

  it("is the only link in the footer that leaves the Arabic site", async () => {
    const { container } = await renderServer(<Footer />);
    const out = Array.from(container.querySelectorAll<HTMLAnchorElement>("a[href^='/']")).filter(
      (link) =>
        !link.getAttribute("href")!.startsWith("/ar") &&
        !/\.[a-z0-9]+$/i.test(link.getAttribute("href")!),
    );
    expect(out.map((link) => link.getAttribute("hreflang"))).toEqual(["en"]);
  });
});

describe("numbers and addresses on an Arabic page", () => {
  // In a right-to-left line "+971 54 375 5150" would lose its + to the end.
  const PHONE = SITE_SETTINGS.contact.phoneDisplay;

  it("isolates every number and address in the contact bar left to right", async () => {
    const { container } = await renderServer(<AnnouncementBar />);
    const isolated = Array.from(container.querySelectorAll('bdi[dir="ltr"]')).map(
      (el) => el.textContent,
    );
    expect(isolated).toEqual([PHONE, SITE_SETTINGS.contact.email, PHONE]);
  });

  it("sets the footer's number and address left to right", async () => {
    const { container } = await renderServer(<Footer />);
    expect(
      container.querySelector(`a[href="tel:${SITE_SETTINGS.contact.phoneE164}"]`),
    ).toHaveAttribute("dir", "ltr");
    expect(
      container.querySelector(`a[href="mailto:${SITE_SETTINGS.contact.email}"]`),
    ).toHaveAttribute("dir", "ltr");
  });

  it("types the newsletter address left to right", async () => {
    await renderServer(<Footer />);
    expect(screen.getByLabelText(t.emailAddress)).toHaveAttribute("dir", "ltr");
  });
});

describe("the footer on an Arabic page", () => {
  it("names its landmarks in Arabic", async () => {
    await renderServer(<Footer />);
    expect(screen.getByRole("navigation", { name: t.footer })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: t.legal })).toBeInTheDocument();
  });

  it("keeps every page it links to in Arabic", async () => {
    const { container } = await renderServer(<Footer />);
    const links = internalLinks(container);
    expect(links.length).toBeGreaterThan(5);
    for (const link of links) expect(link.getAttribute("href")).toMatch(/^\/ar(\/|$|[?#])/);
  });

  it("gives the opening hours in Arabic, with Western digits", async () => {
    const { container } = await renderServer(<Footer />);
    expect(container.textContent).toContain("صباحًا");
    expect(container.textContent).toContain("مساءً");
    expect(container.textContent).not.toMatch(/[٠-٩]/);
    expect(container.textContent).not.toMatch(/\d(am|pm)\b/);
  });

  it("says each social link opens a new tab, in Arabic", async () => {
    await renderServer(<Footer />);
    const outside = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("target") === "_blank");
    expect(outside.length).toBeGreaterThan(0);
    for (const link of outside)
      expect(link).toHaveAccessibleName(expect.stringContaining(t.newTab.trim()));
  });

  it("labels the newsletter field in Arabic", async () => {
    await renderServer(<Footer />);
    expect(screen.getByLabelText(t.emailAddress)).toBeDisabled();
  });
});

describe("an article's card in Arabic", () => {
  const post = summary(
    POSTS.find((p) => p.slug === "wifi-is-not-enough")!,
    "ar",
  );

  it("names its tag in Arabic", () => {
    render(<ArticleCard post={post} level="h3" locale="ar" />);
    expect(screen.getByText(t.tags[post.tags[0]!]!)).toBeInTheDocument();
    expect(screen.queryByText(post.tags[0]!)).toBeNull();
  });

  it("dates it in Arabic with Western digits", () => {
    const { container } = render(<ArticleCard post={post} level="h3" locale="ar" />);
    const date = container.querySelector("time")!;
    expect(date).toHaveAttribute("dateTime", post.date);
    expect(date.textContent).toMatch(ARABIC);
    expect(date.textContent).toMatch(/\d{4}/);
  });

  it("gives its reading time in Arabic", () => {
    const { container } = render(<ArticleCard post={post} level="h3" locale="ar" />);
    expect(container.textContent).toContain(t.blog.minRead(post.minutes));
  });

  it("links to the article's Arabic page", () => {
    mockPathname = "/ar/blog";
    render(<ArticleCard post={post} level="h3" locale="ar" />);
    for (const link of screen.getAllByRole("link"))
      expect(link.getAttribute("href")).toBe(`/ar/blog/${post.slug}`);
  });
});

describe("pairsSentence in Arabic", () => {
  it("names one pair, and asks for it to be picked", () => {
    expect(pairsSentence(["القفل الذكي"], "ar")).toBe(
      "يعمل مع القفل الذكي، في التطبيق نفسه. اختره لترى ما يفعله الاثنان معًا.",
    );
  });

  it("joins the names with the Arabic and, never the English one", () => {
    const sentence = pairsSentence(["القفل الذكي", "المرآب", "الإضاءة"], "ar");
    expect(sentence).toContain("و");
    expect(sentence).not.toMatch(/\band\b|,/);
    expect(sentence).toContain("اختر واحدًا");
  });

  it("says nothing the claims audit would refuse", () => {
    expect(claimProblem(pairsSentence(["أ", "ب", "ج"], "ar"))).toBeNull();
  });
});
