import { expect, test, type Page } from "./fixtures";
import { expectHydrated, expectLegible, withConsentDecided, wordsOnPicture } from "./checks";

/**
 * The standards section under the figures (Figma 4914:839, 2026-11-16), drawn.
 * Its ground is Figma's export, baked to ground.webp and painted by the
 * stylesheet, so what can
 * only be seen in a real engine is held here, on every device: the picture
 * paints, and the copy holds its contrast on it, which axe cannot measure
 * through a picture.
 */

const section = (page: Page) => page.locator('section[aria-labelledby="connectivity"]');

/** The section fully on screen, still, with everything fixed or sticky out of the way. */
async function frame(page: Page) {
  await withConsentDecided(page);
  await page.goto("/");
  await expectHydrated(page);
  await page.evaluate(() => {
    const el = document.querySelector('section[aria-labelledby="connectivity"]')!;
    scrollTo({ top: scrollY + el.getBoundingClientRect().top - 40, behavior: "instant" });
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      if (["fixed", "sticky"].includes(getComputedStyle(el).position))
        el.style.visibility = "hidden";
    }
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const img = new Image();
        img.src = "/landing/connectivity/ground.webp";
        return img.decode().then(
          () => true,
          () => false,
        );
      }),
    )
    .toBe(true);
  await page.waitForTimeout(300);
}

/**
 * How far the red channel runs across the section as painted, 0 to 255,
 * measured in the page: no image library in the specs.
 */
async function spread(page: Page): Promise<number> {
  const png = await page.screenshot({
    clip: (await section(page).boundingBox())!,
    scale: "css",
  });
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    let low = 255;
    let high = 0;
    for (let i = 0; i < data.length; i += 4) {
      low = Math.min(low, data[i]!);
      high = Math.max(high, data[i]!);
    }
    return high - low;
  }, png.toString("base64"));
}

/** Hides the copy and the marks, leaving the ground alone on screen. */
const groundOnly = (page: Page) =>
  page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>(
      'section[aria-labelledby="connectivity"] > *',
    )) {
      el.style.visibility = "hidden";
    }
  });

test.describe("the connectivity section", () => {
  test("sits between the figures and the hardware", async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/");
    const order = await page.evaluate(() => {
      const stats = document.querySelector("[data-stats]")!;
      const own = document.querySelector('section[aria-labelledby="connectivity"]')!;
      const hardware = document.querySelector('section[aria-labelledby="hardware"]')!;
      const follows = (a: Element, b: Element) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return [follows(stats, own), follows(own, hardware)];
    });
    expect(order).toEqual([true, true]);
  });

  test("shows its six marks, each loaded and named", async ({ page }) => {
    await frame(page);
    const marks = section(page)
      .getByRole("list", { name: "Standards we install" })
      .getByRole("img");
    await expect(marks).toHaveCount(6);
    for (const mark of await marks.all()) {
      await expect
        .poll(() => mark.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      await expect(mark).toHaveAttribute("alt", /\S/);
      expect(await mark.evaluate((img) => img.getBoundingClientRect().height)).toBeGreaterThan(0);
    }
  });

  // One of eight site-visit buttons on the homepage until 2026-12-12.
  test("carries no button", async ({ page }) => {
    await frame(page);
    await expect(section(page).getByRole("link")).toHaveCount(0);
  });

  // The frame's 594px again (Shivanshu, 2026-12-14: too short), the copy at
  // its head and the marks at its foot, 88px in.
  test("is the frame's 1200 by 594, centred, the marks at its foot, on a desktop", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the desktop's block");
    await page.setViewportSize({ width: 1440, height: 900 });
    await frame(page);
    const box = (await section(page).boundingBox())!;
    expect(Math.round(box.width)).toBe(1200);
    expect(Math.round(box.height)).toBe(594);
    expect(Math.round(box.x)).toBe((1440 - 1200) / 2);
    const marks = (await section(page).getByRole("list").boundingBox())!;
    expect(Math.round(box.y + box.height - (marks.y + marks.height))).toBe(88);
  });

  // Below lg the block is as tall as its content: the marks 64px under the line.
  test("puts the marks 64px under the line on a phone", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the phone's block");
    await frame(page);
    const s = section(page);
    const line = (await s.locator("p").first().boundingBox())!;
    const marks = (await s.getByRole("list").boundingBox())!;
    expect(Math.round(marks.y - (line.y + line.height))).toBe(64);
  });

  test("runs edge to edge on a phone", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the phone's block");
    await frame(page);
    const box = (await section(page).boundingBox())!;
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    expect(Math.round(box.x)).toBe(0);
    expect(Math.round(box.width)).toBe(width);
  });

  test("paints Figma's ground, not only the flat brown under it", async ({ page }) => {
    await frame(page);
    await groundOnly(page);
    // The blurred lights run from near black to a warm brown; the fallback
    // alone is one flat colour.
    expect(await spread(page)).toBeGreaterThan(30);
  });

  test("holds its copy's contrast on its ground", async ({ page }) => {
    await frame(page);
    const read = await wordsOnPicture(page, section(page), "h2, p");
    expectLegible(await read());
  });
});

// Runs only in the forced-colors project.
test.describe("forced colours @forced-colors", () => {
  test("keeps the section's own colours over its picture", async ({ page }) => {
    await withConsentDecided(page);
    await page.goto("/");
    const heading = section(page).getByRole("heading", { level: 2 });
    await expect(heading).toHaveCSS("color", "rgb(240, 233, 221)");
    await expect(section(page)).toHaveCSS("forced-color-adjust", "none");
  });
});
