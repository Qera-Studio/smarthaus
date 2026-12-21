import { expect, test, type Page } from "./fixtures";
import {
  expectAccessible,
  expectLegible,
  expectNoEmDash,
  withConsentDecided,
  wordsOnPicture,
} from "./checks";

/**
 * The contact card in place of the short enquiry form (Shivanshu, 2026-12-21,
 * his Figma 5221:550), on the homepage, /about and every solution page. Held
 * here is what only a browser shows: its measurements, that its ground paints
 * and turns over in Arabic, and its words' contrast on it, which axe cannot
 * measure through a picture.
 */

const PAGES = ["/", "/about", "/solutions/cameras"];
const card = (page: Page) => page.locator('section[aria-labelledby="contact-card"]');

/** The page, its card on screen with the ground's picture in. */
async function open(page: Page, path: string) {
  await withConsentDecided(page);
  await page.goto(path);
  await card(page).scrollIntoViewIfNeeded();
  await page.evaluate(async () => {
    const image = new Image();
    image.src = "/landing/contact/ground.webp";
    await image.decode();
  });
}

for (const path of PAGES) {
  test(`${path} offers a site visit and contact, and no form`, async ({ page }) => {
    await open(page, path);
    await expect(card(page).getByRole("heading", { level: 2 })).toBeVisible();
    await expect(card(page).locator("form")).toHaveCount(0);
    for (const [name, href] of [
      ["Book a site visit", "/visit"],
      ["Contact us", "/contact"],
    ])
      await expect(card(page).getByRole("link", { name })).toHaveAttribute("href", href!);
    await expectAccessible(page, { include: 'section[aria-labelledby="contact-card"]' });
    await expectNoEmDash(card(page));
  });
}

test("its buttons lead to the two forms, in the page's language", async ({ page }) => {
  await open(page, "/ar");
  await card(page).getByRole("link", { name: "تواصل معنا" }).click();
  await expect(page).toHaveURL(/\/ar\/contact$/);
  await open(page, "/ar");
  await card(page).getByRole("link", { name: "احجز زيارة معاينة" }).click();
  await expect(page).toHaveURL(/\/ar\/visit$/);
});

for (const path of ["/", "/ar"]) {
  // On a phone at its own width, on a desktop at each width the layout turns.
  test(`${path}: every word holds its contrast on the ground`, async ({ page, isMobile }) => {
    for (const width of isMobile ? [null] : [1440, 1024, 768, 640]) {
      if (width) await page.setViewportSize({ width, height: 900 });
      await open(page, path);
      const read = await wordsOnPicture(page, card(page), "h2, p, a[data-variant='outline']");
      expectLegible(await read(), `${width ?? "the phone's width"}`);
    }
  });

  test(`${path}: two buttons side by side at the start of the card's foot`, async ({ page }) => {
    await open(page, path);
    const box = (await card(page).boundingBox())!;
    const [visit, contact] = await card(page)
      .getByRole("link")
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    expect(visit!.top).toBe(contact!.top);
    for (const button of [visit!, contact!]) expect(Math.round(button.height)).toBe(31);
    const between = path === "/" ? contact!.left - visit!.right : visit!.left - contact!.right;
    expect(Math.round(between)).toBe(16);
    const start = path === "/" ? visit!.left - box.x : box.x + box.width - visit!.right;
    const text = (await card(page).locator("p").boundingBox())!;
    const inset = path === "/" ? text.x - box.x : box.x + box.width - (text.x + text.width);
    expect(Math.round(start)).toBe(Math.round(inset));
  });
}

test("is 1220 by the drawing's 594, centred, on a desktop", async ({ page, isMobile }) => {
  test.skip(isMobile, "the desktop's card");
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/");
  const box = (await card(page).boundingBox())!;
  expect([box.x, box.width, box.height].map(Math.round)).toEqual([110, 1220, 594]);
  // The line starts where the drawing's does, 104px down.
  const text = (await card(page).locator("p").boundingBox())!;
  expect(Math.round(text.y - box.y)).toBe(104);
  expect(Math.round(text.width)).toBe(900);
});

test("runs edge to edge on a phone, as tall as it needs", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the phone's card");
  await open(page, "/");
  const box = (await card(page).boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.width).toBe(await page.evaluate(() => document.documentElement.clientWidth));
  expect(box.height).toBeLessThan(450);
});

test("its ground runs from light at the words' start to brown at the end", async ({ page }) => {
  // The flat colour under the picture would pass every contrast check alone.
  for (const [path, light, dark] of [
    ["/", 0.02, 0.9],
    ["/ar", 0.98, 0.1],
  ] as const) {
    await open(page, path);
    const shot = await card(page).screenshot({ scale: "css" });
    const [start, end] = await page.evaluate(
      async ({ b64, at }) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        // Read back twice, which Chromium warns of unless it is told.
        const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d", {
          willReadFrequently: true,
        })!;
        canvas.drawImage(image, 0, 0);
        return at.map(
          (x) => canvas.getImageData(image.width * x, image.height * 0.7, 1, 1).data[0]!,
        );
      },
      { b64: shot.toString("base64"), at: [light, dark] },
    );
    expect(start! - end!, path).toBeGreaterThan(30);
  }
});

// Runs only in the forced-colors project.
test.describe("forced colours @forced-colors", () => {
  test("keeps the card's own colours over its picture", async ({ page }) => {
    await open(page, "/");
    await expect(card(page).locator("h2")).toHaveCSS("color", "rgb(20, 17, 14)");
    const contact = card(page).getByRole("link", { name: "Contact us" });
    await expect(contact).toHaveCSS("color", "rgb(240, 233, 221)");
    await expect(contact).toHaveCSS("background-color", "rgb(10, 8, 7)");
  });
});
