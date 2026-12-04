// usePage(): the page in view, as every client component reads it. The case
// that matters most is the prerender: an English page is built at /en/... and
// usePathname() says so, and the /en must not reach a link (2026-12-04).
import { render, screen } from "@testing-library/react";
import { usePage } from "../use-page";

let mockPath: string | null = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

function Probe() {
  const { locale, path, href, t } = usePage();
  return <output>{[locale, path, href, t.home].join(" | ")}</output>;
}

const read = (pathname: string | null) => {
  mockPath = pathname;
  const { unmount } = render(<Probe />);
  const text = screen.getByRole("status").textContent;
  unmount();
  return text;
};

describe("usePage", () => {
  it.each([
    ["/", "en | / | / | Home"],
    ["/pricing", "en | /pricing | /pricing | Home"],
    ["/solutions/cameras", "en | /solutions/cameras | /solutions/cameras | Home"],
    ["/ar", "ar | / | /ar | الرئيسية"],
    ["/ar/", "ar | / | /ar | الرئيسية"],
    ["/ar/pricing", "ar | /pricing | /ar/pricing | الرئيسية"],
    ["/ar/solutions/cameras", "ar | /solutions/cameras | /ar/solutions/cameras | الرئيسية"],
  ])("reads %s as the visitor sees it", (pathname, expected) => {
    expect(read(pathname)).toBe(expected);
  });

  it.each([
    ["/en", "en | / | / | Home"],
    ["/en/pricing", "en | /pricing | /pricing | Home"],
    [
      "/en/blog/one-home-five-vendors",
      "en | /blog/one-home-five-vendors | /blog/one-home-five-vendors | Home",
    ],
  ])("drops the /en a prerendered English page is built at: %s", (pathname, expected) => {
    expect(read(pathname)).toBe(expected);
  });

  it("does not take a page whose name starts like a language for one", () => {
    expect(read("/area-guide")).toBe("en | /area-guide | /area-guide | Home");
    expect(read("/english")).toBe("en | /english | /english | Home");
  });

  it("reads no pathname at all as the English homepage", () => {
    expect(read(null)).toBe("en | / | / | Home");
  });
});
