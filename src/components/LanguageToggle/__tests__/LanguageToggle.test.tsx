// The toggle: the same page in the other language, and only on request.
import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageToggle } from "../LanguageToggle";

let mockPath: string | null = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

const link = (path: string | null) => {
  mockPath = path;
  render(<LanguageToggle className="toggle" />);
  return screen.getByRole("link");
};

describe("LanguageToggle", () => {
  it.each([
    ["/", "/ar"],
    ["/pricing", "/ar/pricing"],
    ["/solutions/cameras", "/ar/solutions/cameras"],
    ["/blog/one-home-five-vendors", "/ar/blog/one-home-five-vendors"],
  ])("on the English %s, offers the Arabic %s", (path, other) => {
    const toggle = link(path);
    expect(toggle).toHaveAttribute("href", other);
    expect(toggle).toHaveTextContent("العربية");
    expect(toggle).toHaveAttribute("lang", "ar");
    expect(toggle).toHaveAttribute("hrefLang", "ar");
  });

  it.each([
    ["/ar", "/"],
    ["/ar/pricing", "/pricing"],
    ["/ar/solutions/cameras", "/solutions/cameras"],
  ])("on the Arabic %s, offers the English %s", (path, other) => {
    const toggle = link(path);
    expect(toggle).toHaveAttribute("href", other);
    expect(toggle).toHaveTextContent("English");
    expect(toggle).toHaveAttribute("lang", "en");
    expect(toggle).toHaveAttribute("hrefLang", "en");
  });

  it.each([
    ["/en/pricing", "/ar/pricing"],
    ["/en", "/ar"],
  ])("offers the Arabic page, not /en, from %s as it is built", (path, other) => {
    expect(link(path)).toHaveAttribute("href", other);
  });

  it("is named by what it shows, in the other language's own words", () => {
    expect(link("/faq")).toHaveAccessibleName("العربية");
  });

  it("is a plain link that opens in place, keeping the class it was given", () => {
    const toggle = link("/about");
    expect(toggle).toHaveClass("toggle");
    expect(toggle).not.toHaveAttribute("target");
  });

  it("is in the server's HTML, so it works without JavaScript", () => {
    mockPath = "/contact";
    expect(renderToStaticMarkup(<LanguageToggle />)).toBe(
      '<a href="/ar/contact" hrefLang="ar" lang="ar">العربية</a>',
    );
  });

  it("goes to the homepage of the other language when the path is not known yet", () => {
    expect(link(null)).toHaveAttribute("href", "/ar");
  });
});
