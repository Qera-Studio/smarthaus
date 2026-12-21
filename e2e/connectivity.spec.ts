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
async function frame(page: Page, path = "/") {
  await withConsentDecided(page);
  await page.goto(path);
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

/**
 * Each mark's cell and the picture as drawn inside it: `object-fit` leaves the
 * image's box wider or taller than what shows, so the art is worked out from
 * the file's own shape. `start` counts from the page's start edge.
 */
async function drawnMarks(page: Page) {
  const list = section(page).getByRole("list");
  await list.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      list.evaluate((ul) =>
        Array.from(ul.querySelectorAll("img"), (img) => img.complete && img.naturalWidth > 0),
      ),
    )
    .toEqual(Array(6).fill(true));
  // The scroll reveal moves each cell as it comes in.
  await expect
    .poll(() =>
      list.evaluate((ul) =>
        ul.getAnimations({ subtree: true }).every((a) => a.playState !== "running"),
      ),
    )
    .toBe(true);
  return list.evaluate((ul) => {
    const rtl = document.documentElement.dir === "rtl";
    const page = document.documentElement.clientWidth;
    return Array.from(ul.querySelectorAll("img"), (img) => {
      const cell = img.parentElement!.getBoundingClientRect();
      const box = img.getBoundingClientRect();
      const fit = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
      return {
        name: img.alt,
        file: [img.naturalWidth, img.naturalHeight],
        cell: {
          start: rtl ? page - cell.right : cell.left,
          x: cell.x + cell.width / 2,
          y: cell.y,
          middle: cell.y + cell.height / 2,
          width: cell.width,
          height: cell.height,
        },
        art: {
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
          width: img.naturalWidth * fit,
          height: img.naturalHeight * fit,
        },
      };
    });
  });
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
  test("is 1220 by the frame's 594, centred, the marks at its foot, on a desktop", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the desktop's block");
    await page.setViewportSize({ width: 1440, height: 900 });
    await frame(page);
    const box = (await section(page).boundingBox())!;
    expect(Math.round(box.width)).toBe(1220);
    expect(Math.round(box.height)).toBe(594);
    expect(Math.round(box.x)).toBe((1440 - 1220) / 2);
    const marks = (await section(page).getByRole("list").boundingBox())!;
    expect(Math.round(box.y + box.height - (marks.y + marks.height))).toBe(88);
  });

  // Below lg the block is as tall as its content: the marks 64px under the
  // line, and 96px on a phone (Shivanshu, 2026-12-21).
  test("puts the marks 96px under the line on a phone", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the phone's block");
    await frame(page);
    const s = section(page);
    const line = (await s.locator("p").first().boundingBox())!;
    const marks = (await s.getByRole("list").boundingBox())!;
    expect(Math.round(marks.y - (line.y + line.height))).toBe(96);
  });

  // Shivanshu, 2026-12-21: smaller marks, neatly arranged. Down to the
  // narrowest phone, and in both languages, since the cells mirror.
  for (const path of ["/", "/ar"]) {
    test(`sets the marks three across and two down in equal cells on a phone: ${path}`, async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, "the phone's block");
      for (const width of [320, 360, 402]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        const drawn = await drawnMarks(page);
        expect(drawn.map(({ name }) => name)).toEqual([
          "CoSS",
          "Matter",
          "Zigbee",
          "Wi-Fi",
          "Z-Wave",
          "Bluetooth",
        ]);
        const [first] = drawn;
        for (const [i, { cell, art, name }] of drawn.entries()) {
          expect(cell.width, `${name} at ${width}`).toBeCloseTo(first!.cell.width, 0);
          expect(cell.height, `${name} at ${width}`).toBeCloseTo(first!.cell.height, 0);
          // Its column and its row, from the page's own start.
          expect(cell.start, `${name} at ${width}`).toBeCloseTo(drawn[i % 3]!.cell.start, 0);
          expect(cell.y, `${name} at ${width}`).toBeCloseTo(drawn[i - (i % 3)]!.cell.y, 0);
          // Smaller than the file, whole in its cell and in its middle.
          expect(art.height, `${name} at ${width}`).toBeLessThan(30);
          expect(art.width, `${name} at ${width}`).toBeLessThanOrEqual(cell.width + 0.5);
          expect(art.x, `${name} at ${width}`).toBeCloseTo(cell.x, 0);
          expect(art.y, `${name} at ${width}`).toBeCloseTo(cell.middle, 0);
        }
        expect(drawn[1]!.cell.start).toBeGreaterThan(first!.cell.start);
        expect(drawn[2]!.cell.start).toBeGreaterThan(drawn[1]!.cell.start);
        expect(drawn[3]!.cell.y).toBeGreaterThan(first!.cell.y);
      }
    });
  }

  // At one height for all, as before, the heavy words stood over the badges:
  // CoSS carries nearly three times the ink of Wi-Fi.
  test("weighs the marks alike on a phone: no word over the rest, no badge lost", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the phone's block");
    await page.goto("/");
    const drawn = Object.fromEntries((await drawnMarks(page)).map((m) => [m.name, m.art]));
    // CoSS is the only one with no thin part: smaller than either word beside it.
    expect(drawn.CoSS!.width).toBeLessThan(drawn.Matter!.width * 0.85);
    // The badges stand taller than the words they share the rows with.
    for (const badge of ["Wi-Fi", "Z-Wave"]) {
      for (const word of ["CoSS", "Matter", "Zigbee", "Bluetooth"]) {
        expect(drawn[badge]!.height, `${badge} by ${word}`).toBeGreaterThan(drawn[word]!.height);
      }
    }
    // Thin Matter runs the cell's whole width.
    expect(drawn.Matter!.width).toBeGreaterThan(80);
  });

  test("draws every mark at its file's own size from md", async ({ page, isMobile }) => {
    test.skip(isMobile, "wider than a phone");
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      for (const { name, art, file } of await drawnMarks(page)) {
        expect([art.width, art.height].map(Math.round), `${name} at ${width}`).toEqual(file);
      }
    }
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

  // The ground's light corner is at one side and the words start at either.
  for (const path of ["/", "/ar"]) {
    // At each device's own size and at the ends of the line's two inks, where
    // the words come nearest the corner: 640px and 1440px are the worst.
    test(`holds its copy's contrast on its ground: ${path}`, async ({ page, isMobile }) => {
      for (const width of isMobile ? [320, 360, 402, 440, 479] : [480, 640, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await frame(page, path);
        const read = await wordsOnPicture(page, section(page), "h2, p");
        expectLegible(await read(), `${width}`);
      }
    });
  }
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
