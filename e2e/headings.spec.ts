import { test, expect } from "./fixtures";
import { ROUTES } from "./routes";
import { FAQ_PAGE } from "../sanity/seed/faq-page";
import { HOME_PAGE } from "../sanity/seed/home-page";
import { PRICING_PAGE } from "../sanity/seed/pricing-page";

/**
 * One heading system (Shivanshu, 2026-12-12): every heading medium 500, its
 * size one of five roles with that role's leading, and set at the start. Only
 * the closing bands centre their heading, and the homepage's packages
 * (Shivanshu, 2026-12-21); the package cards on /packages did until
 * 2026-12-19. Before the system the site drew its headings in five weights and
 * seven h2 combinations, centred some and not others, and nothing failed. The
 * unit test holds the tokens and the mixin
 * (src/styles/__tests__/headings.test.ts); this holds every page to them.
 *
 * Outside the system: the homepage hero's display title, the "How a job runs"
 * label and "The work so far", which are read and not shown, the homepage's six
 * cards, whose titles are 64px as drawn, larger than any role (2026-12-21,
 * e2e/bento.spec.ts), the 404's particle title and the footer's labels. The coming-soon pages' plain title is a page
 * heading, centred as the 404's (2026-12-12).
 */

const ROLES = { page: 1.1, section: 1.1, group: 1.25, card: 1.25, minor: 1.25 };
const BENTO = "section[aria-labelledby='bento'] :is(h2, h3)";
const OUTSIDE = ["#hero-title", "#our-process", "#stats", BENTO];
const CENTRED = [
  PRICING_PAGE.closing.heading,
  FAQ_PAGE.closing.heading,
  HOME_PAGE.pricing.heading,
  "Coming soon",
];
// The 404 draws its title as particle text.
const PAGES = ROUTES.filter((path) => path !== "/this-page-does-not-exist");

for (const path of PAGES) {
  test(`${path} draws every heading from the heading system`, async ({ page }) => {
    await page.goto(path);
    const { roles, headings } = await page.evaluate(
      ({ roleNames, outside }) => {
        const probe = document.body.appendChild(document.createElement("div"));
        const roles = roleNames.map((role) => {
          probe.style.fontSize = `var(--heading-${role})`;
          return { role, size: parseFloat(getComputedStyle(probe).fontSize) };
        });
        probe.remove();
        const headings = [...document.querySelectorAll("h1, h2, h3")]
          .filter((h) => !h.closest("footer, [aria-hidden='true'], [hidden]"))
          .filter((h) => !outside.some((selector) => h.matches(selector)))
          .map((h) => {
            const style = getComputedStyle(h);
            const size = parseFloat(style.fontSize);
            return {
              text: (h.textContent ?? "").replace(/\s+/g, " ").trim(),
              weight: style.fontWeight,
              size,
              leading: Math.round((parseFloat(style.lineHeight) / size) * 100) / 100,
              align: style.textAlign,
            };
          });
        return { roles, headings };
      },
      { roleNames: Object.keys(ROLES), outside: OUTSIDE },
    );

    expect(headings.length).toBeGreaterThan(0);
    for (const heading of headings) {
      const label = `"${heading.text}" on ${path}`;
      expect(heading.weight, label).toBe("500");
      const fits = roles.filter(
        ({ role, size }) =>
          Math.abs(size - heading.size) < 0.5 &&
          heading.leading === ROLES[role as keyof typeof ROLES],
      );
      expect(fits, `${label}: ${heading.size}px at ${heading.leading}`).not.toEqual([]);
      // WebKit reports start as left on these left-to-right pages.
      const start = heading.align === "left" ? "start" : heading.align;
      expect(start, label).toBe(CENTRED.includes(heading.text) ? "center" : "start");
    }
  });
}
