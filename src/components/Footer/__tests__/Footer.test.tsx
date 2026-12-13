// The footer as rendered: the newsletter that must not accept an address, the
// published contact channels, and the social links' honest names.
import { cleanup, screen, within } from "@testing-library/react";
import { Footer } from "../Footer";
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";
import { seedDoc } from "../../../../sanity/seed";
import { getDoc } from "../../../sanity/fetch";
import type { SiteSettings } from "../../../sanity/types";
import { SOCIAL_ICONS } from "../socials";
import { NEW_TAB, pageMessage } from "../../../lib/contact";
import { renderServer } from "../../../__tests__/helpers/server";

let mockPathname: string | null = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

// The profiles are content (siteSettings.socials); the glyphs are code. Joined
// here, as the footer joins them. The seed is what the ci dataset holds.
const SOCIALS = SITE_SETTINGS.socials.map((social) => ({
  ...social,
  ...SOCIAL_ICONS[social.id],
}));

beforeEach(async () => {
  await renderServer(<Footer />);
});

describe("Footer", () => {
  it("is the contentinfo landmark", async () => {
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });

  it("disables the newsletter field and its button, because nothing would store the address", async () => {
    const input = screen.getByLabelText("Email address");
    expect(input).toBeDisabled();
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
  });

  it("ties the newsletter's reason to the field for assistive technology", async () => {
    const input = screen.getByLabelText("Email address");
    expect(input).toHaveAccessibleDescription("Newsletter opens soon.");
  });

  it("dials the E.164 number and writes to the published address", async () => {
    const footer = screen.getByRole("contentinfo");
    expect(footer.querySelector('a[href="tel:+971543755150"]')).not.toBeNull();
    expect(footer.querySelector('a[href="mailto:hello@smarthaus.ae"]')).not.toBeNull();
  });

  it("says so on every link that opens a new tab, not only the social ones", async () => {
    // The parent company's line and the credit opened new tabs unannounced
    // until 2026-12-04 (WCAG technique G201).
    const outside = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("target") === "_blank");
    expect(outside.length).toBeGreaterThan(SOCIALS.length);
    for (const link of outside)
      expect(link).toHaveAccessibleName(expect.stringMatching(/\(opens in a new tab\)$/));
  });

  it("renders every social link with its honest accessible name, and says it opens a new tab", async () => {
    for (const social of SOCIALS) {
      const link = screen.getByRole("link", { name: social.label + NEW_TAB });
      // WhatsApp always goes to the number in the settings, whatever its href,
      // and starts the message with the page it was sent from (here, "/").
      const href =
        social.id === "whatsapp"
          ? `https://wa.me/${SITE_SETTINGS.contact.whatsapp}?text=${encodeURIComponent(pageMessage("/"))}`
          : social.href;
      expect(link).toHaveAttribute("href", href);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("names no profile as coming soon: X came out (Shivanshu, 2026-12-13)", async () => {
    expect(screen.queryAllByRole("link", { name: /\(profile coming soon\)/ })).toEqual([]);
  });

  it("draws a profile an editor adds before it is live, named as coming soon", async () => {
    // None is seeded now, but the Studio takes one, and X keeps its glyph.
    cleanup();
    const settings = seedDoc("siteSettings", "en") as SiteSettings;
    const soon = {
      id: "x",
      label: "Smarthaus on X (profile coming soon)",
      href: "https://x.com/",
      pending: true,
    } as const;
    jest
      .mocked(getDoc)
      .mockResolvedValueOnce({ ...settings, socials: [...settings.socials, soon] } as never);
    await renderServer(<Footer />);
    const link = screen.getByRole("link", { name: soon.label + NEW_TAB });
    expect(link).toHaveAttribute("href", soon.href);
    expect(link.querySelector("svg path")?.getAttribute("d")).toBe(SOCIAL_ICONS.x.path);
  });

  it("shows the opening hours under the city, from the contact details", async () => {
    // Shivanshu, 2026-11-20. The business's structured data reads the same
    // field, so what search engines are told is what the footer shows.
    expect(screen.getByText("Monday to Saturday, 9am to 6pm")).toBeInTheDocument();
  });

  it("draws every mark in the chip's ink, WhatsApp's too, hidden under the link's own label", async () => {
    // WhatsApp's full-colour logo went for its one-colour glyph (2026-12-13).
    for (const social of SOCIALS) {
      const link = screen.getByRole("link", { name: social.label + NEW_TAB });
      expect(link.querySelector("img")).toBeNull();
      const svg = link.querySelector("svg")!;
      expect(svg.querySelector("path")).toHaveAttribute("d", social.path);
      expect(svg).toHaveAttribute("viewBox", social.viewBox ?? "0 0 24 24");
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg).toHaveAttribute("focusable", "false");
    }
  });
});

// Shivanshu, 2026-12-12: the coming-soon pages are out of every menu and the
// Sitemap link is out of the footer; tagline, newsletter and wordmark stay.
describe("the footer's links", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("lists the nav's solutions under What we install, each to its own page", async () => {
    await renderServer(<Footer />);
    const install = screen.getByRole("list", { name: SITE_SETTINGS.footer.installTitle });
    const { items } = SITE_SETTINGS.solutionsMenu;
    expect(within(install).getAllByRole("link")).toHaveLength(items.length);
    for (const { id, label } of items) {
      expect(within(install).getByRole("link", { name: label })).toHaveAttribute(
        "href",
        `/solutions/${id}`,
      );
    }
  });

  it("sends no one to a coming-soon page or the sitemap's XML", async () => {
    await renderServer(<Footer />);
    const hrefs = [...document.querySelectorAll("footer a")].map((a) => a.getAttribute("href"));
    for (const dead of ["/solutions", "/designers", "/developers", "/sitemap.xml"]) {
      expect(hrefs).not.toContain(dead);
    }
  });

  it("keeps the tagline and the newsletter form", async () => {
    await renderServer(<Footer />);
    expect(screen.getByText(SITE_SETTINGS.footer.tagline)).toBeInTheDocument();
    expect(screen.getByText(SITE_SETTINGS.footer.newsletterTitle)).toBeInTheDocument();
  });
});

describe("the footer's hover roll", () => {
  // Per letter, at Shivanshu's request (2026-09-28): the whole-word roll that
  // briefly replaced it cut elements but read as the word flipping at once.
  // A roll is a label span followed by its aria-hidden animated copy; a
  // per-letter copy spells spaces as non-breaking ones.
  const text = (el: Element) => (el.textContent ?? "").replace(/\u00a0/g, " ");
  const rolls = () =>
    Array.from(screen.getByRole("contentinfo").querySelectorAll('span[aria-hidden="true"]')).filter(
      (el) => {
        const label = el.previousElementSibling;
        return label?.tagName === "SPAN" && text(label) !== "" && text(label) === text(el);
      },
    );

  it("rolls every link label one letter at a time", async () => {
    const animated = rolls();
    expect(animated.length).toBeGreaterThan(10);
    for (const el of animated) {
      expect(el.children).toHaveLength([...text(el)].length);
    }
  });

  it("rolls the phone number and the address by letter too", async () => {
    const labels = rolls().map(text);
    expect(labels).toEqual(expect.arrayContaining(["+971 54 375 5150", "hello@smarthaus.ae"]));
    const phone = rolls().find((el) => text(el) === "+971 54 375 5150")!;
    expect(phone.children.length).toBeGreaterThan(1);
  });
});

describe("the footer's location marks", () => {
  // WCAG 2.4.8: the footer reaches the pages the primary nav does not, so it
  // says which is being read. Rendered again for each path.
  const at = async (path: string) => {
    document.body.innerHTML = "";
    mockPathname = path;
    await renderServer(<Footer />);
  };
  const marked = () =>
    [...document.querySelectorAll('footer [aria-current="page"]')].map((el) =>
      el.getAttribute("href"),
    );

  afterAll(() => {
    mockPathname = "/";
  });

  it("marks the page being read in the pages list", async () => {
    await at("/faq");
    expect(marked()).toEqual(["/faq"]);
  });

  it("marks a legal page in the legal list", async () => {
    await at("/privacy");
    expect(marked()).toEqual(["/privacy"]);
  });

  it("marks the solution being read in the install list, its own page", async () => {
    await at("/solutions/cameras");
    expect(marked()).toEqual(["/solutions/cameras"]);
  });

  it("marks nothing on the homepage, which the footer does not list", async () => {
    await at("/");
    expect(marked()).toEqual([]);
  });
});
