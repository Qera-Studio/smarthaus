// Every internal link keeps the page's language; what is not a page of this
// site keeps its own address.
import { render, screen } from "@testing-library/react";
import { LocaleLink } from "../LocaleLink";

let mockPath = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

const hrefOf = (href: string) => {
  const { unmount } = render(<LocaleLink href={href}>Go</LocaleLink>);
  const value = screen.getByRole("link", { name: "Go" }).getAttribute("href");
  unmount();
  return value;
};

describe("LocaleLink", () => {
  describe("on an English page", () => {
    beforeEach(() => {
      mockPath = "/pricing";
    });

    it.each(["/", "/contact", "/solutions/cameras", "/privacy#cookies"])(
      "leaves %s as it is",
      (href) => {
        expect(hrefOf(href)).toBe(href);
      },
    );

    it("leaves a prerendered page's links free of /en", () => {
      mockPath = "/en/pricing";
      expect(hrefOf("/contact")).toBe("/contact");
    });
  });

  describe("on an Arabic page", () => {
    beforeEach(() => {
      mockPath = "/ar/pricing";
    });

    it.each([
      ["/", "/ar"],
      ["/contact", "/ar/contact"],
      ["/solutions/cameras", "/ar/solutions/cameras"],
      ["/privacy#cookies", "/ar/privacy#cookies"],
      ["/blog?tag=Security", "/ar/blog?tag=Security"],
    ])("keeps %s in Arabic, as %s", (href, expected) => {
      expect(hrefOf(href)).toBe(expected);
    });

    it("does not add a second /ar to a link already in Arabic", () => {
      expect(hrefOf("/ar/contact")).toBe("/ar/contact");
    });

    it.each([
      "https://wa.me/971500000000",
      "mailto:hello@smarthaus.ae",
      "tel:+97140000000",
      "#main",
      "/llms.txt",
      "/hero/hero_carousel/one.webp",
      "//cdn.example.com/a",
    ])("leaves %s, which is not a page here, with its own address", (href) => {
      expect(hrefOf(href)).toBe(href);
    });
  });

  it("passes everything else through to the link", () => {
    mockPath = "/ar";
    render(
      <LocaleLink href="/faq" className="c" aria-current="page" prefetch={false}>
        Questions
      </LocaleLink>,
    );
    const link = screen.getByRole("link", { name: "Questions" });
    expect(link).toHaveClass("c");
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link).toHaveAttribute("href", "/ar/faq");
  });

  describe("with its language fixed, as on the 404 that is both", () => {
    const fixed = (locale: "en" | "ar") => {
      const { unmount } = render(
        <LocaleLink href="/" locale={locale}>
          Home
        </LocaleLink>,
      );
      const href = screen.getByRole("link", { name: "Home" }).getAttribute("href");
      unmount();
      return href;
    };

    it.each(["/ar/nothing", "/nothing", "/en/nothing"])(
      "on %s, keeps English English and Arabic Arabic",
      (path) => {
        mockPath = path;
        expect([fixed("en"), fixed("ar")]).toEqual(["/", "/ar"]);
      },
    );

    it("never hands next/link its own locale prop, which means another thing there", () => {
      mockPath = "/ar/nothing";
      render(
        <LocaleLink href="/" locale="en">
          Home
        </LocaleLink>,
      );
      expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("locale");
    });
  });
});
