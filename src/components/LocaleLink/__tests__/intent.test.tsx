import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { LocaleLink } from "../LocaleLink";

jest.mock("next/navigation", () => ({ usePathname: () => "/contact" }));
// next/link as a plain anchor that shows the prefetch it was handed: Next
// prefetches only in production, so the prop is what a test can see, and
// `false` is documented as no prefetch on screen or on hover.
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ prefetch, onNavigate, children, ...rest }: Record<string, unknown>) => {
    void onNavigate;
    return (
      <a data-prefetch={String(prefetch)} {...(rest as ComponentProps<"a">)}>
        {children as ReactNode}
      </a>
    );
  },
}));

const logo = () => {
  render(
    <>
      <LocaleLink href="/" prefetchOnIntent aria-label="Home">
        Logo
      </LocaleLink>
      <LocaleLink href="/faq">FAQ</LocaleLink>
    </>,
  );
  return screen.getByRole("link", { name: "Home" });
};

describe("a link that prefetches on intent", () => {
  it.each([
    ["a pointer reaching it", fireEvent.pointerEnter],
    ["a focus landing on it", fireEvent.focus],
    ["a finger touching it", fireEvent.touchStart],
  ])("has no prefetch until %s, then Next's default", (_, intend) => {
    const link = logo();
    expect(link).toHaveAttribute("data-prefetch", "false");
    intend(link);
    expect(link).toHaveAttribute("data-prefetch", "null");
  });

  it("never asks for / on a page where nobody reaches for it", () => {
    const link = logo();
    const other = screen.getByRole("link", { name: "FAQ" });
    fireEvent.pointerEnter(other);
    fireEvent.focus(other);
    fireEvent.touchStart(other);
    fireEvent.scroll(window);
    fireEvent.pointerMove(document.body);
    expect(link).toHaveAttribute("data-prefetch", "false");
  });

  it("leaves every other link's prefetch as its caller set it", () => {
    logo();
    const other = screen.getByRole("link", { name: "FAQ" });
    expect(other).toHaveAttribute("data-prefetch", "undefined");
    fireEvent.pointerEnter(other);
    expect(other).toHaveAttribute("data-prefetch", "undefined");
  });
});
