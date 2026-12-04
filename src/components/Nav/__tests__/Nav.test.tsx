import { within } from "@testing-library/react";
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";
import { NAV_LINKS } from "../../../lib/nav-links";
import { Nav, solutionLinks } from "../Nav";
import { renderServer } from "../../../__tests__/helpers/server";

const SOLUTIONS_MENU_ITEMS = SITE_SETTINGS.solutionsMenu.items;

// NavShell owns the open and stuck state and has its own tests. Here it only
// lays its slots out, so what is asserted is what Nav itself puts in them.
jest.mock("../NavShell", () => ({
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

let pathname: string | null = "/";
jest.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: jest.fn() }),
}));

function slot(name: string) {
  return document.querySelector<HTMLElement>(`[data-slot="${name}"]`)!;
}

const zone = () => slot("links").querySelector<HTMLElement>("[data-menu-zone]")!;

// The bar's own items and controls, not the Solutions panel hanging in the
// first: Solutions is a button, the rest links.
const barItems = () => Array.from(slot("links").querySelectorAll<HTMLElement>(":scope > ul > li"));
const barControls = () =>
  Array.from(slot("links").querySelectorAll<HTMLElement>(":scope > ul > li > :first-child"));

describe("Nav", () => {
  it("lists every primary item, in the registry's order, Solutions as a button", async () => {
    await renderServer(<Nav />);
    const controls = barControls();
    expect(controls.map((control) => control.getAttribute("href"))).toEqual(
      NAV_LINKS.map((l) => (l.href === "/solutions" ? null : l.href)),
    );
    expect(controls[0]).toHaveRole("button");
    expect(controls[0]).toHaveAttribute("type", "button");
    // RollingText splits the label into characters; the accessible name is
    // what a screen reader hears, and it must be the whole word.
    controls.forEach((control, index) =>
      expect(control).toHaveAccessibleName(NAV_LINKS[index]!.label),
    );
  });

  it("leaves the open stagger's index to the stylesheet, with no style attribute", async () => {
    // The strict CSP twin reports every style attribute in the server HTML;
    // each item's place comes from :nth-child (menu-styles.test.ts).
    await renderServer(<Nav />);
    const items = barItems();
    expect(items).toHaveLength(NAV_LINKS.length);
    for (const item of items) expect(item).not.toHaveAttribute("style");
  });

  it("marks the current page's link, and only that one", async () => {
    const current = NAV_LINKS[1]!;
    pathname = current.href;
    await renderServer(<Nav />);
    const links = within(slot("links")).getAllByRole("link");
    const marked = links.filter((link) => link.getAttribute("aria-current") === "page");
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveAttribute("href", current.href);
  });

  it("marks Solutions current on a solution's page, though it is a button", async () => {
    pathname = "/solutions/lighting";
    await renderServer(<Nav />);
    const marked = slot("links").querySelectorAll(":scope > ul > li > [aria-current='page']");
    expect(Array.from(marked)).toEqual([zone().querySelector(":scope > button")]);
  });

  it("marks nothing on a page the nav does not list", async () => {
    pathname = "/privacy";
    await renderServer(<Nav />);
    expect(barControls()).toHaveLength(NAV_LINKS.length);
    expect(slot("links").querySelector("[aria-current]")).toBeNull();
  });

  describe("the Solutions menu", () => {
    it("hangs from the Solutions item, and only that one", async () => {
      await renderServer(<Nav />);
      const zones = slot("links").querySelectorAll("[data-menu-zone]");
      expect(zones).toHaveLength(1);
      expect(zone().querySelector(":scope > button")).toHaveAccessibleName("Solutions");
      for (const item of barItems().slice(1)) {
        expect(item).not.toHaveAttribute("data-menu-zone");
        expect(item.querySelector("[data-menu-panel]")).toBeNull();
      }
    });

    it("lists the eight solutions in the panel, after the button, so Tab reaches them next", async () => {
      await renderServer(<Nav />);
      const panel = zone().querySelector<HTMLElement>("[data-menu-panel]")!;
      expect(panel.previousElementSibling).toBe(zone().querySelector(":scope > button"));
      const labels = within(panel)
        .getAllByRole("link")
        .map((link) => link.textContent);
      expect(labels).toEqual(SOLUTIONS_MENU_ITEMS.map((item) => item.label));
    });

    it("hands the phone menu its own copy, with the swipe", async () => {
      await renderServer(<Nav />);
      const phone = slot("solutions");
      expect(within(phone).getAllByRole("link")).toHaveLength(8);
      // The picture is out of the tab order, so only the eight are reachable.
      const media = phone.querySelector("[data-solutions-media]")!;
      expect(media).toHaveAttribute("tabindex", "-1");
    });

    it("sizes each copy's pictures for its own box", async () => {
      await renderServer(<Nav />);
      const desktop = zone().querySelector("[data-menu-panel] img")!;
      const phone = slot("solutions").querySelector("img")!;
      expect(desktop).toHaveAttribute("sizes", "21rem");
      expect(phone).toHaveAttribute("sizes", "(min-width: 25rem) 25rem, 100vw");
    });
  });

  it("names both brand links as the way home", async () => {
    await renderServer(<Nav />);
    for (const name of ["brandMark", "brandFull"]) {
      const link = within(slot(name)).getByRole("link");
      expect(link).toHaveAttribute("href", "/");
      expect(link).toHaveAccessibleName("Smarthaus, home");
    }
  });

  it("puts the site-visit CTA in its slot, pointing at the contact page", async () => {
    await renderServer(<Nav />);
    const cta = within(slot("cta")).getByRole("link", { name: "Book a site visit" });
    expect(cta).toHaveAttribute("href", "/contact");
    // It used to carry data-cursor="none", which hid the pointer over it.
    // Removed at the client's request: the cursor now shows on every control.
    expect(cta).not.toHaveAttribute("data-cursor");
  });

  it("signs the open panel as by MapleTech", async () => {
    await renderServer(<Nav />);
    expect(within(slot("footer")).getByText("by MapleTech")).toBeInTheDocument();
  });
});

/**
 * Where each solution in the menu goes (2026-11-15): its own page once it has
 * one, /solutions until then. All eight have one since that afternoon. The pages are fixed documents, so the list is
 * code's (SOLUTION_SLUGS); the menu's ids are the editors'.
 */
describe("solutionLinks", () => {
  const menu = SITE_SETTINGS.solutionsMenu;
  const linked = solutionLinks(menu).items;

  it("keeps every solution, in the menu's order, with its label and picture", () => {
    expect(linked.map(({ id, label, image }) => ({ id, label, image }))).toEqual(menu.items);
  });

  // Shivanshu, 2026-11-15: every solution in the menu has a page.
  it("sends every solution to its own page", () => {
    for (const item of linked) {
      expect(item).toMatchObject({ href: `/solutions/${item.id}`, page: true });
    }
  });

  it("keeps the menu's own address for a solution without a page", () => {
    const moved = solutionLinks({
      ...menu,
      href: "/what-we-do",
      items: [...menu.items, { ...menu.items[0]!, id: "sauna", label: "Sauna" }],
    }).items;
    expect(moved.find((item) => item.id === "sauna")).toMatchObject({
      href: "/what-we-do",
      page: false,
    });
    expect(moved.find((item) => item.id === "cameras")!.href).toBe("/solutions/cameras");
  });

  it("gives no page to an id the code has no document for", () => {
    const [item] = solutionLinks({ ...menu, items: [{ ...menu.items[0]!, id: "sauna" }] }).items;
    expect(item).toMatchObject({ href: menu.href, page: false });
  });

  it("hands both copies of the menu the same links", async () => {
    await renderServer(<Nav />);
    const desktop = within(document.querySelector<HTMLElement>("[data-menu-panel]")!);
    const phone = within(document.querySelector<HTMLElement>('[data-slot="solutions"]')!);
    for (const copy of [desktop, phone]) {
      expect(copy.getByRole("link", { name: "Cameras" })).toHaveAttribute(
        "href",
        "/solutions/cameras",
      );
      expect(copy.getByRole("link", { name: "Lighting" })).toHaveAttribute(
        "href",
        "/solutions/lighting",
      );
    }
  });
});
