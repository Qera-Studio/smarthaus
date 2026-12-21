import { expect, test, type Page } from "./fixtures";
import {
  clearOver,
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

// A solution's title takes two lines on the narrowest phone, so its words sit
// lower on the picture than the other pages'.
for (const path of ["/", "/ar", "/solutions/cameras"]) {
  // On a phone at every width of one, on a desktop at each the layout turns.
  test(`${path}: every word holds its contrast on the ground`, async ({ page, isMobile }) => {
    for (const width of isMobile ? [320, 360, 375, 402, 440] : [1440, 1024, 768, 700]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, path);
      const read = await wordsOnPicture(page, card(page), "h2, p, a[data-variant='outline']");
      expectLegible(await read(), `${width}`);
    }
  });
}

for (const path of ["/", "/ar"]) {
  test(`${path}: two buttons side by side at the start of the card's foot`, async ({ page }) => {
    await open(page, path);
    const box = (await card(page).boundingBox())!;
    const [visit, contact] = await card(page)
      .getByRole("link")
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    expect(visit!.top).toBe(contact!.top);
    // A little larger than the drawing's 31px (Shivanshu, 2026-12-21).
    for (const button of [visit!, contact!]) expect(Math.round(button.height)).toBe(39);
    const between = path === "/" ? contact!.left - visit!.right : visit!.left - contact!.right;
    expect(Math.round(between)).toBe(16);
    const start = path === "/" ? visit!.left - box.x : box.x + box.width - visit!.right;
    const text = (await card(page).locator("p").boundingBox())!;
    const inset = path === "/" ? text.x - box.x : box.x + box.width - (text.x + text.width);
    expect(Math.round(start)).toBe(Math.round(inset));
  });
}

// The narrowest phone has 272px for the two, in either language.
for (const path of ["/", "/ar"]) {
  test(`${path}: both buttons keep to one line each, inside the card, at 320px`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the phone's card");
    await page.setViewportSize({ width: 320, height: 800 });
    await open(page, path);
    const box = (await card(page).boundingBox())!;
    for (const link of await card(page).getByRole("link").all()) {
      const at = (await link.boundingBox())!;
      expect(Math.round(at.height)).toBe(39);
      expect(at.x).toBeGreaterThanOrEqual(box.x + 23.5);
      expect(at.x + at.width).toBeLessThanOrEqual(box.x + box.width - 23.5);
    }
  });
}

// He asked for 70%, which reads 3.8:1 at worst: 80% is the least that holds
// 4.5:1 wherever the card stands (the contrast test above).
test("sets its line in the title's ink at 80%", async ({ page }) => {
  await open(page, "/");
  await expect(card(page).locator("h2")).toHaveCSS("color", "rgb(20, 17, 14)");
  await expect(card(page).locator("p")).toHaveCSS("color", "rgba(20, 17, 14, 0.8)");
});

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

// Shivanshu, 2026-12-21, from his phone: smaller text, and a lot more room
// between the words and the buttons, so it reads as a tall card.
test.describe("on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone's card");

  /** Where the card's parts stand, from its own head, and what shows of it. */
  const measure = (page: Page) =>
    card(page).evaluate((el) => {
      const own = el.getBoundingClientRect();
      const from = (part: string, edge: "top" | "bottom") =>
        el.querySelector(part)!.getBoundingClientRect()[edge] - own.top;
      return {
        x: own.x,
        width: own.width,
        height: own.height,
        head: from("h2", "top"),
        words: from("p", "bottom"),
        buttons: from("a", "top"),
        foot: own.height - from("a", "bottom"),
        text: getComputedStyle(el.querySelector("p")!).fontSize,
      };
    });

  for (const path of [...PAGES, "/ar", "/ar/solutions/cameras"]) {
    test(`${path}: edge to edge and four by five, its words above and its buttons below`, async ({
      page,
    }) => {
      for (const width of [320, 360, 402]) {
        await page.setViewportSize({ width, height: 800 });
        await open(page, path);
        const at = await measure(page);
        expect([at.x, at.width], `${width}`).toEqual([0, width]);
        expect(at.width / at.height, `${width}`).toBeCloseTo(4 / 5, 2);
        expect(Math.round(at.head), `${width}`).toBe(48);
        expect(Math.round(at.foot), `${width}`).toBe(56);
        // It was 64px at every width.
        expect(at.buttons - at.words, `${width}`).toBeGreaterThan(100);
        expect(at.text).toBe("16px");
      }
    });
  }

  test("more words make it taller, and none of them is cut or touches a button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await open(page, "/");
    const before = await measure(page);
    await card(page)
      .locator("p")
      .evaluate((el) => {
        el.textContent = `${el.textContent} `.repeat(6);
      });
    const after = await measure(page);
    expect(after.height).toBeGreaterThan(before.height);
    expect(Math.round(after.buttons - after.words)).toBe(64);
    expect(Math.round(after.foot)).toBe(56);
  });
});

test("keeps its line at 20px, and only the height it needs, from a tablet up", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the tablet's card");
  await page.setViewportSize({ width: 768, height: 900 });
  for (const path of ["/", "/ar"]) {
    await open(page, path);
    await expect(card(page).locator("p")).toHaveCSS("font-size", "20px");
    // The card's own gap between the words and the buttons, with nothing added.
    const words = (await card(page).locator("p").boundingBox())!;
    const button = (await card(page).getByRole("link").first().boundingBox())!;
    expect(Math.round(button.y - words.y - words.height)).toBe(64);
  }
});

test("its ground runs from light at the words' start to brown at the end", async ({ page }) => {
  // The flat colour under the picture would pass every contrast check alone.
  for (const [path, light, dark] of [
    ["/", 0.02, 0.9],
    ["/ar", 0.98, 0.1],
  ] as const) {
    await open(page, path);
    // Without the chat, the WhatsApp square floats over an Arabic card's dark side.
    await clearOver(card(page));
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
