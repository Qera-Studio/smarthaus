import { expect, test, type Page } from "./fixtures";
import { NAV_OVER_HERO, expectHydrated, withConsentDecided } from "./checks";
import { NAV_LINKS } from "../src/lib/nav-links";

/**
 * From lg the nav at rest lies on the homepage's dark hero, in light ink. axe
 * cannot judge it: the hero's glass is drawn at a negative stacking level
 * beneath the page, and axe does not look under the page, so it measures the
 * ink against the page's light ground and fails it at 1.1:1 (the Arabic About
 * link, 2026-12-05), or skips the link altogether (the English links roll one
 * letter to a span, too short for it; one-word Arabic links read to it as an
 * icon's ligature). So expectAccessible leaves these links' contrast to this
 * spec, which measures what is painted under each one, in both languages. Over
 * everything else, at rest and stuck, e2e/nav-dark-ground.spec.ts measures it.
 */

test.skip(({ isMobile }) => Boolean(isMobile), "the nav lies on the hero only from lg");

const linear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: number[]) =>
  0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!);

/** Each link's ink, and the lightest ground painted under its box. */
async function measure(page: Page) {
  const links = await page.evaluate((selector) => {
    return [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((el) => el.checkVisibility())
      .map((el) => {
        const r = el.getBoundingClientRect();
        const ink = getComputedStyle(el)
          .color.match(/[\d.]+/g)!
          .slice(0, 3)
          .map(Number);
        return { name: el.textContent!.trim(), x: r.x, y: r.y, w: r.width, h: r.height, ink };
      });
  }, NAV_OVER_HERO);
  // The nav out of the way, the ground under it alone on screen.
  await page.locator("[data-site-nav]").evaluate((nav) => (nav.style.opacity = "0"));
  const png = await page.screenshot({ scale: "css" });
  const grounds = await page.evaluate(
    async ({ b64, boxes }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d", {
        willReadFrequently: true,
      })!;
      context.drawImage(bitmap, 0, 0);
      return boxes.map(({ x, y, w, h }) => {
        const { data } = context.getImageData(
          Math.floor(x),
          Math.floor(y),
          Math.ceil(w),
          Math.ceil(h),
        );
        let lightest = [0, 0, 0];
        let best = -1;
        for (let i = 0; i < data.length; i += 4) {
          const sum = data[i]! + data[i + 1]! + data[i + 2]!;
          if (sum > best) [best, lightest] = [sum, [data[i]!, data[i + 1]!, data[i + 2]!]];
        }
        return lightest;
      });
    },
    { b64: png.toString("base64"), boxes: links },
  );
  return links.map((link, i) => ({ ...link, ground: grounds[i]! }));
}

for (const path of ["/", "/ar"]) {
  test(`on ${path} the nav's links read at 4.5:1 on the hero`, async ({ page }) => {
    await withConsentDecided(page);
    await page.goto(path);
    await expectHydrated(page);
    await expect(page.locator("[data-site-nav]")).not.toHaveAttribute("data-stuck", /.*/);
    const links = await measure(page);
    // Every link in the nav, so none slips out of the check.
    expect(links).toHaveLength(NAV_LINKS.length);
    for (const { name, ink, ground } of links) {
      const [light, dark] = [luminance(ink), luminance(ground)].sort((a, b) => b - a);
      const ratio = (light! + 0.05) / (dark! + 0.05);
      expect(ratio, `${name}: ${ink} on ${ground}, ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });
}
