import { HOME_PAGE } from "../sanity/seed/home-page";
import { ui } from "../src/content/ui";
import { contrast, expectAccessible, expectHydrated, withConsentDecided } from "./checks";
import { expect, test, type Page } from "./fixtures";

// The homepage's hardware: eight <details> rows, one open at a time, its picture beside the list
// or under its words on a phone (Figma 5193:578; Shivanshu, 2026-12-20, in place of the
// carousel), taking turns every 4s with a pause button (2026-12-21).

const ITEMS = HOME_PAGE.hardware.items;

// By its id, so the Arabic page finds it too.
const section = (page: Page) => page.locator("section:has(#hardware)");
const rows = (page: Page) => section(page).locator("details");
const open = (page: Page) => section(page).locator("details[open]");
const name = (page: Page, i: number) => rows(page).nth(i).locator("summary");
const picture = (page: Page, i: number) => rows(page).nth(i).locator("img");

/** In either language: found by its English name alone, /ar's turns ran on. */
const pause = (page: Page) =>
  section(page).getByRole("button", {
    name: new RegExp(`^(${ui("en").hardware.pause}|${ui("ar").hardware.pause})$`),
  });

// The section's own animations done; the turns' line loops while they run, so it is at rest.
const settled = (page: Page) =>
  expect
    .poll(() =>
      section(page).evaluate(
        (el) =>
          el
            .getAnimations({ subtree: true })
            .filter(
              (a) =>
                a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity,
            ).length,
      ),
    )
    .toBe(0);

// The turns paused unless a test is about them: a row opening by itself under a test is a race.
async function visit(page: Page, path = "/", { turns = false } = {}) {
  await withConsentDecided(page);
  await page.goto(path);
  await expectHydrated(page);
  await section(page).scrollIntoViewIfNeeded();
  if (!turns && (await pause(page).count())) await pause(page).click();
  await settled(page);
}

/** The open row's index, read in the page. */
const openIndex = (page: Page) =>
  rows(page).evaluateAll((all) => all.findIndex((row) => (row as HTMLDetailsElement).open));

/** Whether the turns' line over the open row is filling, which times each turn. */
const lineState = (page: Page) =>
  open(page)
    .locator("summary")
    .evaluate((el) => getComputedStyle(el, "::before").animationPlayState);

test("shows eight systems under their heading, the first one open", async ({ page }) => {
  await visit(page);
  await expect(
    section(page).getByRole("heading", { level: 2, name: "One stop, full house" }),
  ).toBeVisible();
  await expect(section(page).getByRole("heading", { level: 3 })).toHaveText(
    ITEMS.map((item) => item.title),
  );
  await expect(open(page)).toHaveCount(1);
  await expect(rows(page).first()).toHaveAttribute("open", "");
  await expect(page.getByText(ITEMS[0]!.description)).toBeVisible();
  await expect(picture(page, 0)).toBeVisible();
  for (let i = 1; i < ITEMS.length; i += 1) {
    await expect(page.getByText(ITEMS[i]!.description)).toBeHidden();
    await expect(picture(page, i)).toBeHidden();
  }
});

test("a press opens a row and shuts the one before, and each links to its solution", async ({
  page,
}) => {
  await visit(page);
  for (const i of [3, 7, 1]) {
    await name(page, i).click();
    await expect(open(page)).toHaveCount(1);
    await expect(rows(page).nth(i)).toHaveAttribute("open", "");
    await expect(page.getByText(ITEMS[i]!.description)).toBeVisible();
    // The last picture stays under the new one through the fold, then goes.
    await settled(page);
    await expect(section(page).getByRole("img")).toHaveAccessibleName(ITEMS[i]!.image.alt);
    await expect(section(page).getByRole("link")).toHaveAttribute("href", ITEMS[i]!.href!);
  }
  await section(page).getByRole("link", { name: ITEMS[1]!.cta }).click();
  await expect(page).toHaveURL(new RegExp(`${ITEMS[1]!.href}$`));
});

test("a press on the open row leaves it open: there is always a picture", async ({ page }) => {
  await visit(page);
  await name(page, 0).click();
  await expect(open(page)).toHaveCount(1);
  await expect(picture(page, 0)).toBeVisible();
  await name(page, 2).click();
  await name(page, 2).click();
  await expect(rows(page).nth(2)).toHaveAttribute("open", "");
  await expect(picture(page, 2)).toBeVisible();
});

test("works from the keyboard: Tab from row to row, Enter or Space to open", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone has no Tab");
  await visit(page);
  await name(page, 0).focus();
  // The open row's own link comes between its name and the next.
  await page.keyboard.press("Tab");
  await expect(section(page).getByRole("link", { name: ITEMS[0]!.cta })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(name(page, 1)).toBeFocused();
  await expect(name(page, 1)).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(rows(page).nth(1)).toHaveAttribute("open", "");
  // The focus stays on the row that was pressed.
  await expect(name(page, 1)).toBeFocused();
  await name(page, 4).focus();
  await page.keyboard.press("Space");
  await expect(rows(page).nth(4)).toHaveAttribute("open", "");
  await expect(open(page)).toHaveCount(1);
  // And neither key shuts the open one.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(rows(page).nth(4)).toHaveAttribute("open", "");
});

// Shivanshu, 2026-12-21, after a day of nothing moving by itself.
test.describe("the turns", () => {
  test("open the next row every 4 seconds, in order, a line filling along it", async ({ page }) => {
    await visit(page, "/", { turns: true });
    const at: number[] = [];
    for (const i of [1, 2]) {
      await expect(rows(page).nth(i)).toHaveAttribute("open", "", { timeout: 8000 });
      at.push(Date.now());
    }
    expect(at[1]! - at[0]!).toBeGreaterThan(3500);
    expect(at[1]! - at[0]!).toBeLessThan(5000);
    const line = await name(page, 2).evaluate((el) => {
      const drawn = getComputedStyle(el, "::before");
      const rule = el.parentElement!.getBoundingClientRect().top;
      return {
        over: Math.abs(el.getBoundingClientRect().top - 1 - rule) < 1,
        height: drawn.blockSize,
        state: drawn.animationPlayState,
      };
    });
    expect(line).toEqual({ over: true, height: "2px", state: "running" });
  });

  test("hold while paused, and run on when the button is pressed again", async ({ page }) => {
    await visit(page, "/", { turns: true });
    // Running where the button is, so the hold below is the pause's alone: on a
    // phone the rows once counted as off screen there (checklist 266).
    await pause(page).scrollIntoViewIfNeeded();
    await expect.poll(() => lineState(page)).toBe("running");
    await pause(page).click();
    await expect(pause(page)).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => lineState(page)).toBe("paused");
    const held = await openIndex(page);
    await page.waitForTimeout(5000);
    expect(await openIndex(page)).toBe(held);
    await pause(page).click();
    await expect(pause(page)).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => openIndex(page), { timeout: 8000 }).toBe(held + 1);
  });

  // The rows run past a phone's screen, so they take turns while they reach its
  // middle, not while 40% of them is on it, which asked for nearly the whole
  // screen (checklist 266).
  test("run on a phone with only part of the rows in the middle of the screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await visit(page, "/", { turns: true });
    const list = section(page).locator("div:has(> details)");
    const { height, top } = await list.evaluate((el) => el.getBoundingClientRect());
    expect(height).toBeGreaterThan(640);
    // Their top at 60% of the screen: in its middle band, with less than 40% of
    // them on screen, since they are taller than it.
    await page.evaluate((by) => window.scrollBy({ top: by, behavior: "instant" }), top - 0.6 * 640);
    const held = await openIndex(page);
    await expect.poll(() => openIndex(page), { timeout: 8000 }).toBe((held + 1) % ITEMS.length);
  });

  test("hold while the rows are off screen", async ({ page }) => {
    await visit(page, "/", { turns: true });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const held = await openIndex(page);
    await page.waitForTimeout(5000);
    expect(await openIndex(page)).toBe(held);
  });

  test("hold under keyboard focus in the list, so a reader tabbing through is not raced", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a phone has no Tab");
    await visit(page, "/", { turns: true });
    await pause(page).focus();
    await page.keyboard.press("Tab");
    await expect(name(page, 0)).toBeFocused();
    const held = await openIndex(page);
    await page.waitForTimeout(5000);
    expect(await openIndex(page)).toBe(held);
  });

  // The row shut under the finger, its button gone by the release, so the
  // press opened nothing: 9 of 12 held 180 to 260ms across a turn (2026-12-21).
  test("hold while the list is pressed, so a turn never takes the button from under it", async ({
    page,
  }) => {
    await visit(page, "/", { turns: true });
    const held = await openIndex(page);
    await section(page).getByRole("link").hover();
    await page.mouse.down();
    await page.waitForTimeout(5000);
    expect(await openIndex(page)).toBe(held);
    await page.mouse.up();
    await expect(page).toHaveURL(new RegExp(`${ITEMS[held]!.href}$`), { timeout: 15_000 });
  });

  test("run on from where they stood once a press lets go, with no fresh 4 seconds", async ({
    page,
  }) => {
    await visit(page, "/", { turns: true });
    const held = await openIndex(page);
    // A second from the end, whatever the page took to get here.
    const line = (to?: number) =>
      page.evaluate((to) => {
        const turn = document
          .getAnimations()
          .find((a) => (a as CSSAnimation).animationName?.includes("hardware-turn"))!;
        if (to !== undefined) turn.currentTime = to;
        return turn.currentTime as number;
      }, to);
    await page.getByText(ITEMS[held]!.description).hover();
    await page.mouse.down();
    await line(3000);
    await page.waitForTimeout(1500);
    expect(await line()).toBeCloseTo(3000, 0);
    await page.mouse.up();
    const from = Date.now();
    await expect.poll(() => openIndex(page), { intervals: [50] }).toBe(held + 1);
    expect(Date.now() - from).toBeGreaterThan(700);
    expect(Date.now() - from).toBeLessThan(3000);
  });

  test("end for good at a press on a row, and the pause button goes with them", async ({
    page,
  }) => {
    await visit(page, "/", { turns: true });
    await name(page, 3).click();
    await expect(pause(page)).toHaveCount(0);
    await page.waitForTimeout(5000);
    await expect(rows(page).nth(3)).toHaveAttribute("open", "");
    await expect(open(page)).toHaveCount(1);
  });

  // A shift with no input counts against CLS (ours is under 0.05): every row opens to one height.
  for (const path of ["/", "/ar"]) {
    test(`${path}: a row opening by itself moves nothing outside the section, frame by frame`, async ({
      page,
      isMobile,
    }) => {
      const widths = isMobile ? [0, 320] : [768, 1024, 1440];
      // Each of the eight changes watched to its end, at every width.
      test.setTimeout(widths.length * 30_000);
      for (const width of widths) {
        if (width) await page.setViewportSize({ width, height: 900 });
        await visit(page, path);
        const tops = await section(page).evaluate(async (el) => {
          const under = el.nextElementSibling!;
          const all = [...el.querySelectorAll("details")];
          const seen: number[] = [];
          const read = () => seen.push(under.getBoundingClientRect().top + window.scrollY);
          for (const row of [...all.slice(1), all[0]!]) {
            read();
            row.open = true;
            const end = performance.now() + 1700;
            while (performance.now() < end) {
              await new Promise(requestAnimationFrame);
              read();
            }
          }
          return seen;
        });
        expect(tops.length, `${width}px`).toBeGreaterThan(8 * 4);
        expect(Math.max(...tops) - Math.min(...tops), `${width}px`).toBeLessThan(1);
      }
    });
  }
});

// One clock and one curve (Shivanshu, 2026-12-21; it stood still 0.2s first). Every part is read
// each frame, so a delay, a second curve or a duration of its own shows. Within one frame, as
// WebKit on a slow machine reads transitions and animations a few milliseconds apart.
test("a change moves every part together: 90% of the way at 0.3s, done at 1.5s", async ({
  page,
}) => {
  await visit(page);
  // From a row further down, as every turn but the last: a press below the open
  // row on a phone shuts it at once instead, to keep the pressed row in place.
  await name(page, 3).click();
  await settled(page);
  const { before, seen, began } = await rows(page)
    .nth(1)
    .evaluate(async (row) => {
      const last = row.parentElement!.querySelector("details[open]")!;
      const words = (el: Element) => el.querySelector("summary")!.nextElementSibling!;
      const size = (el: Element) => parseFloat(getComputedStyle(el.querySelector("h3")!).fontSize);
      /** How far a picture stands from its frame, in its own heights. */
      const off = (el: Element) => {
        const picture = el.querySelector("img")!;
        const { top, height } = picture.getBoundingClientRect();
        return (top - picture.parentElement!.getBoundingClientRect().top) / height;
      };
      const read = () => ({
        at: document.timeline.currentTime as number,
        going: +getComputedStyle(words(last)).opacity,
        stays: off(last),
        parts: {
          opens: row.getBoundingClientRect().height,
          shuts: last.getBoundingClientRect().height,
          grows: size(row),
          shrinks: size(last),
          slides: off(row),
          words: +getComputedStyle(words(row)).opacity,
        },
      });
      const before = read();
      row.querySelector("summary")!.click();
      const seen = [];
      do {
        await new Promise(requestAnimationFrame);
        seen.push(read());
      } while (seen.at(-1)!.at - seen[0]!.at < 1800);
      const change = row
        .getAnimations({ subtree: true })
        .find((a) => (a as CSSAnimation).animationName?.includes("hardware-in"))!;
      return { before, seen, began: change.startTime as number };
    });
  const end = seen.at(-1)!.parts;
  const start = { ...before.parts, slides: -1, words: 0 };
  const parts = Object.keys(end) as (keyof typeof end)[];
  // On the change's own clock: a slow machine's first frame comes well into it.
  const frames = [
    { ms: 0, done: parts.map(() => 0) },
    ...seen.map(({ at, parts: now }) => ({
      ms: at - began,
      done: parts.map((part) => (now[part] - start[part]) / (end[part] - start[part])),
    })),
  ];
  for (const [i, { ms, done }] of frames.entries()) {
    const last = frames[i - 1] ?? frames[0]!;
    expect(Math.min(...done), `${ms}ms: ${done}`).toBeGreaterThan(Math.max(...last.done) - 0.01);
  }
  // By hand between the two frames round a moment, since none falls on it.
  const at = (moment: number) => {
    const next = frames.findIndex(({ ms }) => ms >= moment);
    const [a, b] = [frames[next - 1]!, frames[next]!];
    return a.done[0]! + ((moment - a.ms) / (b.ms - a.ms)) * (b.done[0]! - a.done[0]!);
  };
  expect(at(300)).toBeGreaterThan(0.86);
  expect(at(300)).toBeLessThan(0.93);
  // Moving from the first frame, and never a cut: a rush, then a settling.
  expect(at(50)).toBeGreaterThan(0.08);
  expect(at(50)).toBeLessThan(0.25);
  expect(at(600)).toBeGreaterThan(0.95);
  expect(at(600)).toBeLessThan(0.995);
  expect(at(1560)).toBeCloseTo(1, 2);
  // The old words fade, not cut, never come back up, and are gone early; the
  // last picture stays.
  expect(seen.some((f) => f.going > 0.02 && f.going < 0.98)).toBe(true);
  for (const [i, f] of seen.entries()) {
    expect(f.going).toBeLessThanOrEqual((seen[i - 1]?.going ?? 1) + 0.01);
    if (f.at - began > 260) expect(f.going).toBeLessThan(0.02);
    expect(Math.abs(f.stays)).toBeLessThan(0.005);
  }
});

test("loads every picture as the section nears, before its row is opened", async ({ page }) => {
  await visit(page);
  for (let i = 0; i < ITEMS.length; i += 1) {
    await expect
      .poll(() => picture(page, i).evaluate((img: HTMLImageElement) => img.naturalWidth), {
        message: ITEMS[i]!.title,
      })
      .toBeGreaterThan(0);
  }
  await expect(open(page)).toHaveCount(1);
});

test("but none of them on a page still at its top", async ({ page }) => {
  await withConsentDecided(page);
  const asked: string[] = [];
  page.on("request", (request) => {
    const file = ITEMS.map((item) => item.image.src).find((src) =>
      request.url().includes(encodeURIComponent(src)),
    );
    if (file) asked.push(file);
  });
  await page.goto("/");
  await expectHydrated(page);
  await page.waitForLoadState("networkidle");
  expect(asked).toEqual([]);
});

test("a shut row's name reads at 4.5:1 or better, and at full ink under a mouse", async ({
  page,
  isMobile,
}) => {
  await visit(page);
  const read = () =>
    rows(page)
      .nth(1)
      .locator("h3")
      .evaluate((h3) => {
        const numbers = (color: string) => color.match(/[\d.]+/g)!.map(Number);
        const ground = numbers(getComputedStyle(document.documentElement).backgroundColor);
        const alpha = Number(getComputedStyle(h3).opacity);
        const ink = numbers(getComputedStyle(h3).color).slice(0, 3);
        return { alpha, ground, ink: ink.map((c, i) => c * alpha + ground[i]! * (1 - alpha)) };
      });
  const { ink, ground } = await read();
  expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5);
  if (isMobile) return;
  await name(page, 1).hover();
  await expect.poll(async () => (await read()).alpha).toBe(1);
});

for (const path of ["/", "/ar"]) {
  test(`${path}: passes axe with the first row open and with another`, async ({ page }) => {
    await visit(page, path);
    await expectAccessible(page, { include: "section:has(#hardware)" });
    await name(page, 5).click();
    await settled(page);
    await expectAccessible(page, { include: "section:has(#hardware)" });
  });
}

test.describe("from lg, beside the list", () => {
  test.skip(({ isMobile }) => isMobile, "a phone's picture is in its row");

  const box = (page: Page) =>
    rows(page)
      .first()
      .locator("..")
      .evaluate((list) => {
        const { height, width } = list.getBoundingClientRect();
        return { height, width };
      });

  for (const path of ["/", "/ar"]) {
    for (const width of [1024, 1280, 1440]) {
      test(`${path} at ${width}px: the list and the picture keep their size for every row`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await visit(page, path);
        const first = await box(page);
        const place = await picture(page, 0).boundingBox();
        for (let i = 1; i < ITEMS.length; i += 1) {
          await name(page, i).click();
          await settled(page);
          const title = ITEMS[i]!.title;
          expect(Math.abs((await box(page)).height - first.height), title).toBeLessThan(1);
          const here = (await picture(page, i).boundingBox())!;
          expect(here.width, title).toBeCloseTo(place!.width, 0);
          expect(here.height, title).toBeCloseTo(place!.height, 0);
          expect(here.x, title).toBeCloseTo(place!.x, 0);
        }
      });
    }
  }

  // Both rows fold on one clock, so the section under the list never stirs.
  test("the list keeps its height through the fold, frame by frame", async ({ page }) => {
    await visit(page);
    const heights = await rows(page)
      .nth(5)
      .evaluate(async (row) => {
        const list = row.parentElement!;
        const seen = [list.getBoundingClientRect().height];
        row.querySelector("summary")!.click();
        const end = performance.now() + 1700;
        while (performance.now() < end) {
          await new Promise(requestAnimationFrame);
          seen.push(list.getBoundingClientRect().height);
        }
        return seen;
      });
    expect(heights.length).toBeGreaterThan(3);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1.5);
  });

  test("the picture stands level with the list, top to foot, 64px from it", async ({ page }) => {
    await visit(page);
    const list = (await rows(page).first().locator("..").boundingBox())!;
    const row = (await rows(page).first().boundingBox())!;
    const shown = (await picture(page, 0).boundingBox())!;
    expect(shown.y).toBeCloseTo(list.y, 0);
    expect(shown.height).toBeCloseTo(list.height, 0);
    expect(shown.x - (row.x + row.width)).toBeCloseTo(64, 0);
    expect(shown.x + shown.width).toBeCloseTo(list.x + list.width, 0);
    // And the list with the heading, not stepped in from it.
    const heading = (await section(page).locator("h2").boundingBox())!;
    expect((await rows(page).nth(1).locator("h3").boundingBox())!.x).toBeCloseTo(heading.x, 0);
  });

  // Up when its row is further down the list, down when further up. The last shows wherever the
  // new one has not reached, and goes once covered.
  for (const [to, way] of [
    [4, "up"],
    [1, "down"],
  ] as const) {
    test(`slides the new picture ${way} over the last, which stays still, when row ${to + 1} opens`, async ({
      page,
    }) => {
      await visit(page);
      if (way === "down") {
        await name(page, 3).click();
        await settled(page);
      }
      await expect
        .poll(() => picture(page, to).evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      const frames = await rows(page)
        .nth(to)
        .evaluate(async (row, up) => {
          const last = row.parentElement!.querySelector("details[open]")!;
          const from = last.querySelector("img")!;
          const into = row.querySelector("img")!;
          /** The topmost picture at a height, at the frame's middle. */
          const on = (x: number, y: number) =>
            document.elementsFromPoint(x, y).find((el) => el.tagName === "IMG");
          row.querySelector("summary")!.click();
          const seen = [];
          const end = performance.now() + 1700;
          while (performance.now() < end) {
            await new Promise(requestAnimationFrame);
            const frame = into.parentElement!.getBoundingClientRect();
            const box = into.getBoundingClientRect();
            const x = frame.left + frame.width / 2;
            const edge = up ? box.top : box.bottom;
            const sign = up ? 1 : -1;
            const inside = edge + 2 * sign;
            const outside = edge - 2 * sign;
            // Only on screen: nothing is hit outside it.
            const within = (y: number) =>
              y > Math.max(frame.top, 0) + 1 && y < Math.min(frame.bottom, innerHeight) - 1;
            seen.push({
              frame: frame.top,
              from: from.getBoundingClientRect().top,
              into: box.top,
              shown: getComputedStyle(from).visibility === "visible",
              covered: within(inside) ? on(x, inside) === into : null,
              uncovered: within(outside) ? on(x, outside) === from : null,
            });
          }
          return seen;
        }, way === "up");
      const moving = frames.filter((f) => Math.abs(f.into - f.frame) > 1);
      expect(moving.length).toBeGreaterThan(2);
      for (const f of moving) {
        expect(Math.abs(f.from - f.frame)).toBeLessThan(1);
        expect(f.shown).toBe(true);
        if (way === "up") expect(f.into).toBeGreaterThan(f.frame);
        else expect(f.into).toBeLessThan(f.frame);
        expect(f.covered ?? true).toBe(true);
        expect(f.uncovered ?? true).toBe(true);
      }
      expect(moving.some((f) => f.covered !== null && f.uncovered !== null)).toBe(true);
      const at = frames.at(-1)!;
      expect(at.into).toBeCloseTo(at.frame, 0);
      expect(at.shown).toBe(false);
    });
  }
});

test.describe("on a phone, inside the row", () => {
  test.skip(({ isMobile }) => !isMobile, "from lg the picture stands beside the list");

  test("the picture is under the open row's words, the column wide", async ({ page }) => {
    await visit(page);
    await name(page, 2).click();
    await settled(page);
    const row = (await rows(page).nth(2).boundingBox())!;
    const next = (await rows(page).nth(3).boundingBox())!;
    const link = (await section(page).getByRole("link").boundingBox())!;
    const shown = (await picture(page, 2).boundingBox())!;
    expect(shown.y).toBeGreaterThanOrEqual(link.y + link.height + 16);
    expect(shown.width).toBeCloseTo(row.width, 0);
    expect(shown.width / shown.height).toBeCloseTo(693 / 565, 1);
    // And clear of the next row's line.
    expect(shown.y + shown.height).toBeLessThanOrEqual(next.y - 24);
  });

  // The row above folds by a whole picture, which took the pressed one off screen. Read as the
  // press lands: Playwright's own scroll out from under the consent banner is not the row's.
  test("a pressed row stays under the finger, however much folds above it", async ({ page }) => {
    await visit(page);
    for (const [pressed, at] of [
      [1, 200],
      [5, 120],
      [2, 500],
      [7, 160],
    ] as const) {
      await name(page, pressed).evaluate((summary, top) => {
        window.scrollBy({ top: summary.getBoundingClientRect().top - top, behavior: "instant" });
      }, at);
      const pressedAt = name(page, pressed).evaluate(
        (summary) =>
          new Promise<number>((resolve) => {
            const read = () => resolve(summary.getBoundingClientRect().top);
            window.addEventListener("click", read, { capture: true, once: true });
          }),
      );
      await name(page, pressed).tap();
      const before = await pressedAt;
      await expect(rows(page).nth(pressed)).toHaveAttribute("open", "");
      await settled(page);
      const after = (await name(page, pressed).boundingBox())!.y;
      expect(Math.abs(after - before), ITEMS[pressed]!.title).toBeLessThan(1.5);
    }
  });
});

test.describe("under reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("one row gives way to the next at once", async ({ page }) => {
    await visit(page);
    const at = await rows(page)
      .nth(3)
      .evaluate(async (row) => {
        row.querySelector("summary")!.click();
        for (let i = 0; i < 2; i += 1) await new Promise(requestAnimationFrame);
        const shown = row.querySelector("img")!.parentElement!;
        return {
          shown: Number(getComputedStyle(shown).opacity),
          open: row.parentElement!.querySelectorAll("details[open]").length,
        };
      });
    expect(at).toEqual({ shown: 1, open: 1 });
    await expect(picture(page, 0)).toBeHidden();
  });

  test("the rows never take turns, and there is no pause button", async ({ page }) => {
    await visit(page, "/", { turns: true });
    await expect(section(page).getByRole("button")).toHaveCount(0);
    await page.waitForTimeout(5000);
    await expect(rows(page).first()).toHaveAttribute("open", "");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the first row is open and the others open by themselves, one at a time", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText(ITEMS[0]!.description)).toBeVisible();
    await name(page, 2).click();
    await expect(page.getByText(ITEMS[2]!.description)).toBeVisible();
    await expect(page.getByText(ITEMS[0]!.description)).toBeHidden();
    await expect(open(page)).toHaveCount(1);
    await expect(section(page).getByRole("link")).toHaveAttribute("href", ITEMS[2]!.href!);
  });
});
