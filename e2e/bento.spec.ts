import AR from "../sanity/seed/ar/homePage.json";
import { HOME_PAGE } from "../sanity/seed/home-page";
import { ui } from "../src/content/ui";
import {
  contrast,
  expectHydrated,
  expectLegible,
  expectNoHorizontalOverflow,
  withConsentDecided,
  wordsOnPicture,
} from "./checks";
import { expect, test, type Page } from "./fixtures";

/**
 * The six cards under the homepage's hardware (Shivanshu's design,
 * 2026-12-21), drawn: three rows from lg, mirrored in Arabic, two across from
 * md and one on a phone; every word on its own ground, the SIRA emblem
 * included, which axe cannot measure; and the demo's card one link.
 */

const LANGUAGES = [
  {
    lang: "en",
    path: "/",
    visit: "/visit",
    heading: HOME_PAGE.bento.heading,
    lead: HOME_PAGE.bento.lead,
  },
  {
    lang: "ar",
    path: "/ar",
    visit: "/ar/visit",
    heading: AR["bento.heading"],
    lead: AR["bento.lead"],
  },
] as const;
const [PRIVACY, TEAM, RESPONSE, LICENCE, LOCK_IN, DEMO] = [0, 1, 2, 3, 4, 5];

const section = (page: Page) => page.locator('section[aria-labelledby="bento"]');
const card = (page: Page, at: number) => section(page).getByRole("listitem").nth(at);

async function open(page: Page, path: string) {
  await withConsentDecided(page);
  await page.goto(path);
  await expectHydrated(page);
  await section(page).scrollIntoViewIfNeeded();
}

/** Each card's box in whole pixels, in reading order. */
const boxes = (page: Page) =>
  section(page)
    .getByRole("listitem")
    .evaluateAll((items) =>
      items.map((item) => {
        const { x, y, width, height } = item.getBoundingClientRect();
        return { x, y: y + scrollY, width, height, right: x + width, foot: y + scrollY + height };
      }),
    );

for (const { lang, path, visit, heading, lead } of LANGUAGES) {
  const rtl = lang === "ar";

  test.describe(`the six cards, ${lang}`, () => {
    test("sit between the hardware and the care, under a title and its line", async ({ page }) => {
      await open(page, path);
      await expect(page.getByRole("region", { name: heading, exact: true })).toHaveCount(1);
      const around = await section(page).evaluate((el) =>
        [el.previousElementSibling, el.nextElementSibling].map((s) =>
          s?.getAttribute("aria-labelledby"),
        ),
      );
      expect(around).toEqual(["hardware", "care"]);
      const title = section(page).getByRole("heading", { level: 2 });
      await expect(title).toHaveText(heading);
      await expect(section(page).getByText(lead)).toBeVisible();
      // At the start, on the column's own edge, as the hardware's is.
      const starts = await page.evaluate((rtl) => {
        const edge = (id: string) => {
          const { left, right } = document
            .querySelector(`section[aria-labelledby="${id}"] h2`)!
            .getBoundingClientRect();
          return Math.round(rtl ? right : left);
        };
        return [edge("bento"), edge("hardware")];
      }, rtl);
      expect(starts[0]).toBe(starts[1]);
    });

    test("are three rows from lg, each two cards of one height that fill the column", async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "the desktop's grid");
      for (const width of [1024, 1440, 1645]) {
        await page.setViewportSize({ width, height: 900 });
        await open(page, path);
        const all = await boxes(page);
        const column = (await section(page).boundingBox())!;
        const list = (await section(page).getByRole("list").boundingBox())!;
        expect(list.x - column.x, `${width}: centred`).toBeCloseTo(
          column.x + column.width - list.x - list.width,
          0,
        );
        for (const [a, b] of [
          [all[PRIVACY]!, all[TEAM]!],
          [all[RESPONSE]!, all[LICENCE]!],
          [all[LOCK_IN]!, all[DEMO]!],
        ] as const) {
          const [start, end] = rtl ? [b, a] : [a, b];
          expect(a.y, `${width}: one row`).toBeCloseTo(b.y, 0);
          expect(a.height, `${width}: one height`).toBeCloseTo(b.height, 0);
          expect(a.height, `${width}: the design's 275px, or its words'`).toBeGreaterThanOrEqual(
            274.5,
          );
          expect(end.x - start.right, `${width}: 16px between`).toBeCloseTo(16, 0);
          expect(start.x, `${width}: from the column's start`).toBeCloseTo(list.x, 0);
          expect(end.right, `${width}: to its end`).toBeCloseTo(list.x + list.width, 0);
        }
        // Wide and narrow, narrow and wide, then two halves.
        const of = (at: number) => all[at]!.width / list.width;
        for (const wide of [PRIVACY, LICENCE]) expect(of(wide)).toBeGreaterThan(0.74);
        for (const narrow of [TEAM, RESPONSE]) expect(of(narrow)).toBeLessThan(0.25);
        expect(of(LOCK_IN)).toBeCloseTo(of(DEMO), 2);
        expect(all[RESPONSE]!.y - all[PRIVACY]!.foot).toBeCloseTo(16, 0);
        expect(all[LOCK_IN]!.y - all[LICENCE]!.foot).toBeCloseTo(16, 0);
        await expectNoHorizontalOverflow(page);
      }
    });

    test("are 275px to a row at the design's width", async ({ page, isMobile }) => {
      test.skip(isMobile, "the desktop's grid");
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, path);
      for (const { height } of await boxes(page)) expect(Math.abs(height - 275)).toBeLessThan(8);
    });

    test("stand two across on a tablet, privacy and the licence a whole row each", async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "a tablet's width, once");
      await page.setViewportSize({ width: 768, height: 1024 });
      await open(page, path);
      const all = await boxes(page);
      const list = (await section(page).getByRole("list").boundingBox())!;
      for (const whole of [PRIVACY, LICENCE]) expect(all[whole]!.width).toBeCloseTo(list.width, 0);
      expect(all[TEAM]!.y).toBeCloseTo(all[RESPONSE]!.y, 0);
      expect(all[LOCK_IN]!.y).toBeCloseTo(all[DEMO]!.y, 0);
      expect(all[TEAM]!.x < all[RESPONSE]!.x).toBe(!rtl);
      await expectNoHorizontalOverflow(page);
    });

    test("stack on a phone, one under the other, 16px apart", async ({ page, isMobile }) => {
      test.skip(!isMobile, "the phone's stack");
      await open(page, path);
      const all = await boxes(page);
      for (const [at, box] of all.entries()) {
        expect(box.width).toBeCloseTo(all[0]!.width, 0);
        if (at) expect(box.y - all[at - 1]!.foot).toBeCloseTo(16, 0);
      }
      await expectNoHorizontalOverflow(page);
    });

    test("draw the villa whole, inside its card, and load both drawings", async ({ page }) => {
      await open(page, path);
      for (const at of [PRIVACY, LOCK_IN]) {
        await card(page, at).scrollIntoViewIfNeeded();
        const drawing = card(page, at).getByRole("img");
        await expect
          .poll(() => drawing.evaluate((img: HTMLImageElement) => img.naturalWidth))
          .toBeGreaterThan(0);
        await expect(drawing).toHaveAttribute("alt", /\S+ \S+ \S+/);
      }
      const frame = (await card(page, PRIVACY).boundingBox())!;
      const villa = (await card(page, PRIVACY).getByRole("img").boundingBox())!;
      expect(villa.x).toBeGreaterThanOrEqual(frame.x - 0.5);
      expect(villa.y).toBeGreaterThanOrEqual(frame.y - 0.5);
      expect(villa.x + villa.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
      expect(villa.y + villa.height).toBeLessThanOrEqual(frame.y + frame.height + 0.5);
    });

    test("hold every word's contrast on its own ground", async ({ page, isMobile }) => {
      for (const width of isMobile ? [0] : [1024, 1440]) {
        if (width) await page.setViewportSize({ width, height: 900 });
        await open(page, path);
        for (const at of [PRIVACY, TEAM, RESPONSE, LICENCE, LOCK_IN, DEMO]) {
          // The digits are decoration, their titles read in their place.
          const read = await wordsOnPicture(
            page,
            card(page, at),
            "h3:not(:has(.visually-hidden)), p, a, [aria-hidden='true'] > :nth-child(2)",
          );
          expectLegible(await read(), `${lang}, ${width || "a phone"}`);
        }
      }
    });

    // Its words took more lines when they stopped before the emblem, and it was
    // this tall for them. They are wider since and it is not to shrink
    // (Shivanshu, 2026-12-21). Measured then, in English and Arabic.
    test("keep the SIRA card the height it had on a phone", async ({ page, isMobile }) => {
      test.skip(!isMobile, "the phone's card");
      for (const [width, before] of [
        [320, 251],
        [360, 229],
        [402, 206],
      ] as const) {
        await page.setViewportSize({ width, height: 800 });
        await open(page, path);
        const own = (await card(page, LICENCE).boundingBox())!;
        expect(Math.abs(own.height - before), `${width}: ${own.height}px`).toBeLessThanOrEqual(2);
        // And no taller than that for want of room: the words fit inside it.
        const text = (await card(page, LICENCE).locator("p").boundingBox())!;
        expect(own.y + own.height - (text.y + text.height), `${width}`).toBeGreaterThan(23);
      }
    });

    // Shivanshu, 2026-12-21: the card's full width, over the emblem. A line's
    // mean hides one bright stroke under one letter, so each is held against
    // the brightest pixel in its box, words hidden, at every phone's width.
    test("run the SIRA card's words over the emblem on a phone, legible on its brightest line", async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, "from md the words end before it");
      for (const width of [320, 360, 402, 430]) {
        await page.setViewportSize({ width, height: 800 });
        await open(page, path);
        const own = card(page, LICENCE);
        // Its reveal over and the page still, so the picture is of this box.
        await own.evaluate((el) =>
          Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
        );
        await own.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
        const { emblem, lines, room, title } = await own.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const drawn = getComputedStyle(el, "::after");
          const start = parseFloat(drawn.left);
          const lines = [...el.querySelectorAll<HTMLElement>("h3, p")].flatMap((text) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            const ink = getComputedStyle(text)
              .color.match(/[\d.]+/g)!
              .map(Number);
            return [...range.getClientRects()].map(({ x, y, width, height }) => ({
              text: `${text.tagName} ${Math.round(y - box.y)}px down`,
              ink,
              x: x - box.x,
              y: y - box.y,
              width,
              height,
            }));
          });
          const paragraph = el.querySelector("p")!.getBoundingClientRect();
          const title = el.querySelector("h3")!;
          const result = {
            emblem: [start, start + parseFloat(drawn.width)] as const,
            lines,
            // What is left of the card beside its text: its own padding.
            room: box.width - paragraph.width,
            title:
              title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight),
          };
          for (const text of el.querySelectorAll<HTMLElement>("h3, p"))
            text.style.visibility = "hidden";
          return result;
        });
        expect(room, `${width}: 24px each side`).toBeCloseTo(48, 0);
        // One line wherever the words fit: 340px in English, 386 in Arabic.
        expect(Math.round(title), `${width}: the title's lines`).toBe(
          width >= (rtl ? 386 : 340) ? 1 : 2,
        );
        const over = lines.filter(({ x, width: w }) => x < emblem[1] && x + w > emblem[0]);
        expect(over.length, `${width}: lines over the emblem`).toBeGreaterThan(2);

        const png = await page.screenshot({ clip: (await own.boundingBox())!, scale: "css" });
        const brightest = await page.evaluate(
          async ({ b64, lines }) => {
            const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
            const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d", {
              willReadFrequently: true,
            })!;
            context.drawImage(bitmap, 0, 0);
            return lines.map(({ x, y, width, height }) => {
              const { data } = context.getImageData(x, y, Math.ceil(width), Math.ceil(height));
              let top = [0, 0, 0];
              for (let i = 0; i < data.length; i += 4)
                if (data[i]! + data[i + 1]! + data[i + 2]! > top[0]! + top[1]! + top[2]!)
                  top = [data[i]!, data[i + 1]!, data[i + 2]!];
              return top;
            });
          },
          { b64: png.toString("base64"), lines },
        );
        // The emblem is there to be crossed: brighter than the card anywhere.
        expect(Math.max(...brightest.map(([red]) => red!)), `${width}: painted`).toBeGreaterThan(
          60,
        );
        expectLegible(
          lines.map(({ text, ink }, i) => ({
            text,
            floor: 4.5,
            ratio: contrast(ink, brightest[i]!),
          })),
          `${lang}, ${width}, on the emblem's brightest line`,
        );
      }
    });

    test("end the SIRA card's words before the emblem from md", async ({ page, isMobile }) => {
      test.skip(isMobile, "the wider card's");
      for (const width of [1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await open(page, path);
        const { emblem, words } = await card(page, LICENCE).evaluate((el) => {
          const drawn = getComputedStyle(el, "::after");
          const start = el.getBoundingClientRect().x + parseFloat(drawn.left);
          const lines = [...el.querySelectorAll("h3, p")].flatMap((text) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            return [...range.getClientRects()];
          });
          return {
            emblem: [start, start + parseFloat(drawn.width)] as const,
            words: [
              Math.min(...lines.map(({ left }) => left)),
              Math.max(...lines.map(({ right }) => right)),
            ] as const,
          };
        });
        if (rtl) expect(words[0], `${width}`).toBeGreaterThanOrEqual(emblem[1]);
        else expect(words[1], `${width}`).toBeLessThanOrEqual(emblem[0]);
      }
    });

    test("open the site visit page from anywhere on the demo's card", async ({ page }) => {
      await open(page, path);
      const demo = card(page, DEMO);
      await demo.scrollIntoViewIfNeeded();
      await expect(demo.getByRole("link")).toHaveAttribute("href", visit);
      // Its middle, over the text: the link lies on the whole card.
      const box = (await demo.boundingBox())!;
      await demo.click({ position: { x: box.width / 2, y: box.height - 40 } });
      await expect(page).toHaveURL(new RegExp(`${visit}$`));
    });

    // Both loop for good, so each stops at a press (WCAG 2.2.2).
    test("move the villa and the lock's rings, and stop each at a press", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await open(page, path);
      for (const [at, words] of [
        [PRIVACY, ui(lang).villa],
        [LOCK_IN, ui(lang).rings],
      ] as const) {
        const own = card(page, at);
        await own.scrollIntoViewIfNeeded();
        const drawing = own.getByRole("img");
        await expect(drawing).not.toHaveAttribute("src", /-still\.svg$/);
        await own.getByRole("button", { name: words.stop }).click();
        await expect(drawing).toHaveAttribute("src", /-still\.svg$/);
        // The other goes on.
        await expect(section(page).locator('img[src$="-still.svg"]')).toHaveCount(1);
        await own.getByRole("button", { name: words.start }).click();
        await expect(drawing).not.toHaveAttribute("src", /-still\.svg$/);
      }
    });

    test("hold both drawings still under reduced motion, with nothing to stop", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, path);
      await expect(section(page).locator('img[src$="-still.svg"]')).toHaveCount(2);
      await expect(section(page).getByRole("button")).toHaveCount(0);
    });

    test("ring the whole of the demo's card, inside its edge, for a keyboard", async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, "a keyboard");
      await open(page, path);
      const link = card(page, DEMO).getByRole("link");
      await link.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      const ring = await link.evaluate((el) => {
        const { outlineStyle, outlineWidth, outlineOffset, width, height } = getComputedStyle(
          el,
          "::after",
        );
        const box = el.closest("li")!.getBoundingClientRect();
        return {
          line: [outlineStyle, outlineWidth, outlineOffset],
          off: [parseFloat(width) - box.width, parseFloat(height) - box.height].map(Math.round),
        };
      });
      expect(ring).toEqual({ line: ["solid", "2px", "-6px"], off: [0, 0] });
    });
  });
}

test.describe("the six cards without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("are all there, words and drawings", async ({ page }) => {
    await page.goto("/");
    await section(page).scrollIntoViewIfNeeded();
    await expect(section(page).getByRole("listitem")).toHaveCount(6);
    for (const { text } of [
      HOME_PAGE.bento.privacy,
      HOME_PAGE.bento.team,
      HOME_PAGE.bento.response,
      HOME_PAGE.bento.licence,
      HOME_PAGE.bento.demo,
    ])
      await expect(section(page).getByText(text)).toBeVisible();
    await expect(section(page).getByRole("img")).toHaveCount(2);
    // Nothing to stop where nothing was started.
    await expect(section(page).getByRole("button")).toHaveCount(0);
  });
});

// Runs only in the forced-colors project.
test.describe("forced colours @forced-colors", () => {
  test("keep the cards' own colours, so their words never sit on a gradient they were not drawn for", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await page.goto("/");
    for (const item of await section(page).getByRole("listitem").all())
      await expect(item).toHaveCSS("forced-color-adjust", "none");
    await expect(card(page, LICENCE).getByRole("heading")).toHaveCSS("color", "rgb(248, 245, 240)");
    await expect(card(page, PRIVACY).getByRole("heading")).toHaveCSS("color", "rgb(20, 17, 14)");
  });
});
