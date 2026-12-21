// A link to the page already open goes back to its top. Next leaves a page
// where it is for a link to itself, since the address does not change; that
// a press in the browser gets there is e2e/process.spec.ts's.
// And a press below the page's start hands the keyboard to main; that it
// does after a real navigation is e2e/link-to-top.spec.ts's.
import { createElement, type ComponentProps, type MouseEvent } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { LocaleLink } from "../LocaleLink";

let mockPath = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));
// jsdom has no router, and without one next/link never calls onNavigate. This
// calls it as Next does: on a press that stays in the tab.
function mockLink({ onNavigate, ...rest }: ComponentProps<"a"> & { onNavigate?: () => void }) {
  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    onNavigate?.();
  };
  return createElement("a", { ...rest, onClick });
}
jest.mock("next/link", () => ({ __esModule: true, default: mockLink }));

const scrollTo = jest.fn();
beforeEach(() => {
  scrollTo.mockReset();
  window.scrollTo = scrollTo;
});

const press = (path: string, href: string, props?: Partial<ComponentProps<typeof LocaleLink>>) => {
  mockPath = path;
  render(
    <LocaleLink href={href} {...props}>
      Go
    </LocaleLink>,
  );
  fireEvent.click(screen.getByRole("link", { name: "Go" }));
};

it.each([
  ["/visit", "/visit"],
  ["/en/visit", "/visit"],
  ["/ar/visit", "/visit"],
  ["/ar", "/"],
])("on %s, a press of %s goes back to the top, at once", (path, href) => {
  press(path, href);
  expect(scrollTo.mock.calls).toEqual([[{ top: 0, behavior: "instant" }]]);
});

it.each([
  ["another page", "/contact"],
  ["a place on it", "/visit#fields"],
  ["the same page asked another way", "/visit?from=nav"],
])("leaves %s to the router", (_, href) => {
  press("/visit", href);
  expect(scrollTo).not.toHaveBeenCalled();
});

it("leaves the same page in the other language to the router", () => {
  press("/visit", "/visit", { locale: "ar" });
  expect(scrollTo).not.toHaveBeenCalled();
});

describe("the keyboard after a press below the page's start", () => {
  // The layout's order: the bar and the nav, then main, then the footer.
  const page = (path: string, where: "nav" | "main" | "footer", href: string) => {
    mockPath = path;
    render(
      <>
        <nav>{where === "nav" && <LocaleLink href={href}>Go</LocaleLink>}</nav>
        <main data-testid="main">
          <p>The page</p>
          {where === "main" && <LocaleLink href={href}>Go</LocaleLink>}
        </main>
        <footer>{where === "footer" && <LocaleLink href={href}>Go</LocaleLink>}</footer>
        <button type="button">Elsewhere</button>
      </>,
    );
    const link = screen.getByRole("link", { name: "Go" });
    link.focus();
    fireEvent.click(link);
    return { link, main: screen.getByTestId("main") };
  };

  it.each([
    ["another page", "/contact"],
    ["the page already open", "/visit"],
  ])("from the footer, to %s, goes to main, without moving the page", (_, href) => {
    const focus = jest.spyOn(HTMLElement.prototype, "focus");
    const { main } = page("/visit", "footer", href);
    expect(document.activeElement).toBe(main);
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it("from inside main goes to main too, the link being on its way out", () => {
    const { main } = page("/visit", "main", "/contact");
    expect(document.activeElement).toBe(main);
  });

  it("gives main up once focus moves on, so a press on its text cannot take it", () => {
    const { main } = page("/visit", "footer", "/contact");
    screen.getByRole("button", { name: "Elsewhere" }).focus();
    expect(main).not.toHaveAttribute("tabindex");
  });

  it.each([
    ["in the nav, to another page", "nav", "/contact"],
    ["in the nav, to the page already open", "nav", "/visit"],
    ["in the footer, to a place on a page", "footer", "/privacy#cookies"],
  ] as const)("leaves focus on a link %s", (_, where, href) => {
    const { link, main } = page("/visit", where, href);
    expect(document.activeElement).toBe(link);
    expect(main).not.toHaveAttribute("tabindex");
  });

  // Safari gives a pressed link no focus, so the link itself decides.
  it.each([
    ["in the footer, goes to main", "footer", "main"],
    ["in the nav, leaves it where it was", "nav", "body"],
  ] as const)("with nothing focused, as after a press in Safari, a link %s", (_, where, to) => {
    mockPath = "/visit";
    render(
      <>
        <nav>{where === "nav" && <LocaleLink href="/contact">Go</LocaleLink>}</nav>
        <main data-testid="main" />
        <footer>{where === "footer" && <LocaleLink href="/contact">Go</LocaleLink>}</footer>
      </>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Go" }));
    expect(document.activeElement).toBe(to === "main" ? screen.getByTestId("main") : document.body);
  });

  it("does nothing when the document has no focus to speak of", () => {
    mockPath = "/visit";
    render(
      <>
        <main data-testid="main" />
        <footer>
          <LocaleLink href="/contact">Go</LocaleLink>
        </footer>
      </>,
    );
    const active = jest.spyOn(document, "activeElement", "get").mockReturnValue(null);
    fireEvent.click(screen.getByRole("link", { name: "Go" }));
    active.mockRestore();
    expect(screen.getByTestId("main")).not.toHaveAttribute("tabindex");
  });
});
