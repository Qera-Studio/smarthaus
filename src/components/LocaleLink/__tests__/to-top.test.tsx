// A link to the page already open goes back to its top. Next leaves a page
// where it is for a link to itself, since the address does not change; that
// a press in the browser gets there is e2e/process.spec.ts's.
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
