import { expectNoHorizontalOverflow } from "./checks";
import { test } from "./fixtures";
import { ROUTES } from "./routes";
import { LOCALES, localePath } from "../src/lib/locale";

/**
 * WCAG 1.4.10 Reflow: at 320 CSS pixels wide (1280px at 400% zoom) nothing
 * scrolls sideways, on every page, in both languages: right to left, a page
 * overflows on the other side. A launch gate floor item, untested until
 * 2026-12-04 (Arabic until 2026-12-12): the projects stopped at a 360px phone
 * and 200% zoom at 720px. Tagged @zoom, so it runs once, in the zoom-200
 * project, at this width.
 */
test.use({ viewport: { width: 320, height: 640 } });

for (const locale of LOCALES) {
  for (const route of ROUTES.map((path) => localePath(path, locale))) {
    test(`${route} reflows at 320px with nothing sideways @zoom`, async ({ page }) => {
      await page.goto(route);
      await expectNoHorizontalOverflow(page);
    });
  }
}
