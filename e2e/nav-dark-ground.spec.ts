import { contrast, expectHydrated, withConsentDecided, withoutScrollTimelines } from "./checks";
import { expect, test, type Page } from "./fixtures";

/**
 * The floating bar over dark ground (checklist 71, Shivanshu, 2026-12-19). Its
 * dark ink read at 1.4 to 2.3:1 over a dark section, so the part of the bar
 * that lies over one is drawn again in light ink on dark glass, cut along the
 * section's own edge (Nav/ground.ts, Nav.module.scss "Over dark ground"). On a
 * phone or a touch screen the whole bar turns instead, in one layer.
 *
 * axe sees none of it: the ground is a picture, a blur and a clip. So this
 * reads the pixels. At each stop every word in the bar is hidden and what is
 * painted behind it measured, against whichever ink shows at that very pixel:
 * the light copy's where the cut shows it, the real words' everywhere else.
 */

const bar = (page: Page) => page.locator("[data-site-nav]");
const copy = (page: Page) => page.locator("[data-nav-inverse]");

/** The bar's words and marks, and the light copy's of the same. */
const REAL =
  "[data-site-nav] :is(span > a:has(svg), nav > ul > li > :is(a, button) > span, button[aria-controls])";
const COPY = "[data-nav-inverse] :is(li > span > span, span:has(> svg))";

async function scrollTo(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  // From lg the bar is a capsule once the page's head has gone (NavShell), a
  // frame or two after the scroll.
  if (y > 100) await expect(bar(page)).toHaveAttribute("data-stuck", /.*/);
  else await expect(bar(page)).not.toHaveAttribute("data-stuck", /.*/);
  // On a phone the whole bar turns, and stays dark for a moment after the dark
  // has gone (LIGHT_HOLD_MS), so what it says is read once it has settled. It
  // says nothing for its first moment on a page, so an unset ground is no answer.
  // The frames are the observer's and React's, however slow the machine: on
  // GitHub's the bar turned between the reading of its ink and of its glass.
  await page.evaluate(async () => {
    const bar = document.querySelector<HTMLElement>("[data-site-nav]")!;
    const copy = getComputedStyle(document.querySelector("[data-nav-inverse]")!);
    const frames = async () => {
      for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame);
    };
    await frames();
    if (!bar.dataset.ground && copy.display !== "none") return;
    let was;
    do {
      was = bar.dataset.ground;
      await new Promise((done) => setTimeout(done, 250));
      await frames();
    } while (bar.dataset.ground !== was);
  });
  // The bar's own fades and its shrink, and anything the stop set off.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .querySelector("[data-site-nav]")!
            .getAnimations({ subtree: true })
            .filter((a) => a.playState === "running" && a.timeline instanceof DocumentTimeline)
            .length,
      ),
    )
    .toBe(0);
}

/**
 * The lowest contrast anywhere under the bar's words, and how many pixels of
 * each ink were read. Two pictures of the bar: one with its words hidden, and
 * one with their boxes painted, green for dark ink and magenta for light, so
 * the cut decides which is which, pixel by pixel.
 */
async function read(page: Page) {
  const box = (await bar(page).boundingBox())!;
  const width = page.viewportSize()!.width;
  const x = Math.max(0, Math.floor(box.x));
  const clip = {
    x,
    y: Math.max(0, Math.floor(box.y)),
    width: Math.floor(Math.min(width, box.x + box.width)) - x,
    height: Math.floor(box.height),
  };
  const inks = await page.evaluate(
    ({ real, inverse }) => {
      // A logo's ink is its drawing's, which may not be its link's.
      const channels = (el: Element) =>
        getComputedStyle(el.querySelector("svg") ?? el)
          .color.match(/[\d.]+/g)!
          .slice(0, 3)
          .map(Number);
      const light = channels(document.querySelector(inverse)!);
      let dark = [0, 0, 0];
      for (const el of document.querySelectorAll(real)) {
        // The whole bar turned: its own words are light then.
        const turned = channels(el)[0]! > 128;
        el.toggleAttribute("data-light", turned);
        if (!turned) dark = channels(el);
      }
      return { light, dark };
    },
    { real: REAL, inverse: COPY },
  );
  const hidden = await page.addStyleTag({
    content: `:is(${REAL}, ${COPY}) * { opacity: 0 !important; }`,
  });
  const ground = await page.screenshot({ clip, scale: "css" });
  const marks = await page.addStyleTag({
    content: `
      :is(${REAL}) { background: #0f0 !important; }
      :is(${REAL})[data-light], :is(${COPY}) { background: #f0f !important; }`,
  });
  const marked = await page.screenshot({ clip, scale: "css" });
  for (const tag of [marks, hidden]) await tag.evaluate((el) => (el as Element).remove());

  const found = await page.evaluate(
    async (pictures) => {
      const [under, over] = await Promise.all(
        pictures.map(async (b64) => {
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
          context.drawImage(bitmap, 0, 0);
          return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
        }),
      );
      // Each ink's grounds, once each: what it is worst on is worked out below.
      const grounds = { dark: new Set<string>(), light: new Set<string>() };
      const pixels = { dark: 0, light: 0 };
      for (let i = 0; i < over!.length; i += 4) {
        const [r, g, b] = [over![i]!, over![i + 1]!, over![i + 2]!];
        const ink = r < 5 && g > 250 && b < 5 ? "dark" : r > 250 && g < 5 && b > 250 ? "light" : "";
        if (!ink) continue;
        pixels[ink] += 1;
        grounds[ink].add(`${under![i]},${under![i + 1]},${under![i + 2]}`);
      }
      return { pixels, dark: [...grounds.dark], light: [...grounds.light] };
    },
    [ground.toString("base64"), marked.toString("base64")],
  );
  let worst = { ratio: Infinity, at: "" };
  for (const ink of ["dark", "light"] as const) {
    for (const on of found[ink]) {
      const ratio = contrast(inks[ink], on.split(",").map(Number));
      if (ratio < worst.ratio) worst = { ratio, at: `${ink} ink on ${on}` };
    }
  }
  return { ...worst, ...found.pixels };
}

/**
 * Text wants 4.5:1. Below lg the bar holds no words but its button's, which
 * stand on the button's own ground, so what is read there is the logo and the
 * menu icon, and a drawing wants 3:1 (WCAG 1.4.11).
 */
const floor = (isMobile: boolean) => (isMobile ? 3 : 4.5);

async function open(page: Page, path: string) {
  await withConsentDecided(page);
  await page.goto(path);
  await expectHydrated(page);
  // Playwright's WebKit leaves the blur out of a screenshot, so the page's
  // words and small icons stood sharp under the glass, where Safari melts them
  // into it. Both Chromium devices read them blurred. The words a stylesheet
  // draws as well: the homepage's figures roll in an ::after of its own colour,
  // under the bar at 812px, and a slow runner read them there at 2.6:1.
  if (page.context().browser()?.browserType().name() === "webkit") {
    await page.addStyleTag({
      content: `main *, main *::before, main *::after { color: transparent !important; }
        main [class*="_open"] { visibility: hidden !important; }`,
    });
  }
}

/** Not a multiple of a section's height or of the screen's, so the stops land
 *  on the sections' edges as well as inside them. */
const STEP_PX = 173;

/** Every stop down the page until the footer takes the bar away. */
async function stops(page: Page) {
  const end = await page.evaluate(
    () => document.querySelector("footer")!.offsetTop - innerHeight * 0.4,
  );
  return Array.from({ length: Math.floor((end - 120) / STEP_PX) }, (_, i) => 120 + i * STEP_PX);
}
for (const path of [
  "/",
  "/packages",
  "/about",
  "/visit",
  "/solutions/cameras",
  "/ar/solutions/audio",
])
  test(`the bar's words and marks hold their contrast over every part of ${path}`, async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(120_000);
    await open(page, path);
    const seen = { dark: 0, light: 0 };
    for (const y of await stops(page)) {
      await scrollTo(page, y);
      const { ratio, at, dark, light } = await read(page);
      expect(dark + light, `no words were read at ${y}px`).toBeGreaterThan(400);
      expect(ratio, `${at} at ${y}px, ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        floor(isMobile),
      );
      seen.dark += dark;
      seen.light += light;
    }
    // Both were drawn on the way down, or nothing here was tested.
    expect(seen.dark, "the dark ink never showed").toBeGreaterThan(0);
    expect(seen.light, "the light copy never showed").toBeGreaterThan(0);
  });

// The contact card's ground is a mid-brown, darkest in the middle of the screen,
// where the bar is. Its title, blurred there under the glass, brought the dark
// ink to 3.9:1 on Arabic pages, over 40px of scroll the stops above can step
// over. So the title's own way under the bar is read closely.
for (const path of [
  "/about",
  "/solutions/smart-lock",
  "/ar/solutions/audio",
  "/ar/solutions/cameras",
])
  test(`the bar holds its contrast as the contact card's title passes under it on ${path}`, async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(120_000);
    await open(page, path);
    for (const width of isMobile ? [null] : [1024, 1440]) {
      if (width) await page.setViewportSize({ width, height: 800 });
      await scrollTo(page, 200);
      const from = await page.locator("#contact-card").evaluate((title) => {
        const bar = document.querySelector("[data-site-nav]")!.getBoundingClientRect();
        return title.getBoundingClientRect().top + scrollY - bar.bottom;
      });
      for (let y = from; y < from + 150; y += 15) {
        await scrollTo(page, y);
        const { ratio, at, light } = await read(page);
        expect(ratio, `${at}, ${y - from}px in, ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
          floor(isMobile),
        );
        expect(light, "the light copy shows over the card").toBeGreaterThan(0);
      }
    }
  });

// At rest from lg the bar has no glass of its own. On a solution page it lies
// half on the picture, where the light copy shows on the picture's own shade,
// and half past its edge. Every solution, and in Arabic, where the picture and
// the row change sides. In dark ink alone it read at 1.0 to 3.8:1.
//
// A page can be opened with any of its three pictures, and keeps it: the
// menu's, its hero strip card's and its hardware row's (Shivanshu, 2026-12-21).
// So all 24 are measured, the homepage's two put in the page's own frame.
for (const path of [
  ...["cameras", "lighting", "audio", "ac", "garage", "smart-lock", "wall-controller", "curtains"],
].flatMap((slug) => [`/solutions/${slug}`, `/ar/solutions/${slug}`]))
  test(`at rest on ${path} the bar's words hold 4.5:1 on the picture and past it`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "below lg the bar floats at the screen's foot, in its glass");
    test.setTimeout(120_000);
    await open(page, path.startsWith("/ar") ? "/ar" : "/");
    const others = await page
      .locator(`:is([data-hero-strip] ul:not([data-copy]) li, details):has(a[href="${path}"]) img`)
      .evaluateAll((images) => images.map((image) => (image as HTMLImageElement).src));
    expect(others, "a card of the strip and a hardware row lead here").toHaveLength(2);
    await open(page, path);
    for (const width of [1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await scrollTo(page, 0);
      for (const picture of [null, ...others]) {
        const at = `${picture ?? "its own picture"} at ${width}px`;
        await page.locator("[data-solution-picture] img").evaluate(async (el, src) => {
          const image = el as HTMLImageElement;
          image.dataset.own ??= image.src;
          image.srcset = "";
          image.src = (src ?? image.dataset.own!).replace(/w=\d+/, "w=1920");
          await image.decode();
        }, picture);
        await expect
          .poll(async () => (await read(page)).ratio, { message: at })
          .toBeGreaterThanOrEqual(4.5);
        const { dark, light } = await read(page);
        expect(dark, `nothing lies past ${at}`).toBeGreaterThan(0);
        expect(light, `nothing lies on ${at}`).toBeGreaterThan(0);
      }
    }
  });

/** Somewhere on /visit the bar lies wholly over the dark, and somewhere wholly over light. */
async function places(page: Page) {
  return page.evaluate(() => {
    const top = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect().top + scrollY;
    const nav = document.querySelector("[data-site-nav]")!.getBoundingClientRect();
    // The bar sits at the head of the screen from lg and at its foot below it.
    const barAt = innerWidth >= 1024 ? 0 : nav.top;
    return {
      dark: top("[data-process]") + innerHeight - barAt,
      light: top("main form") + 40 - barAt,
    };
  });
}

test("turns whole while its menu is open over the dark, and back when it shuts", async ({
  page,
  isMobile,
}) => {
  await open(page, "/visit");
  const { dark } = await places(page);
  const menu = isMobile
    ? page.locator("[data-site-nav] button[aria-controls]")
    : page.locator("[data-menu-zone] > button");

  await scrollTo(page, dark);
  // A phone's bar is always one sheet; from lg it is only while a menu is open.
  const alone = async () =>
    isMobile
      ? await expect(bar(page)).toHaveAttribute("data-ground", "dark")
      : await expect(bar(page)).not.toHaveAttribute("data-ground", /.*/);
  await alone();
  if (isMobile) await menu.tap();
  else await menu.hover();
  await expect(bar(page)).toHaveAttribute("data-ground", "dark");
  // One sheet now: the bar's own ink is light, and the copy stands aside.
  await expect(copy(page)).toHaveCSS("opacity", "0");
  await scrollTo(page, dark);
  const { ratio, at } = await read(page);
  expect(ratio, `${at}, ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(floor(isMobile));

  if (isMobile) await menu.tap();
  else await page.mouse.move(5, 500);
  await expect(bar(page)).not.toHaveAttribute(isMobile ? "data-open" : "data-ground", /.*/);
  await alone();

  // Nothing dark under it here, nor under as much as the open menu covers.
  await page.goto("/faq");
  await expectHydrated(page);
  await scrollTo(page, 900);
  if (isMobile) await menu.tap();
  else await menu.hover();
  await expect(bar(page)).toHaveAttribute("data-ground", "light");
});

// On an iPhone the light copy came off the bar in a fast scroll, and both bars
// showed at once until it stopped (Shivanshu, 2026-12-21, checklist 232). The
// phone scrolls ahead of the page's drawing, which no emulator does, so this
// holds what makes it impossible: one bar is drawn there, at every frame.
test("a phone's bar is one layer through a fast scroll, and turns whole", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "with a mouse the bar turns along the section's own edge");
  await open(page, "/");
  await expect(copy(page)).toBeHidden();
  const seen = await page.evaluate(async () => {
    const [bar, copy] = ["[data-site-nav]", "[data-nav-inverse]"].map((selector) =>
      document.querySelector<HTMLElement>(selector)!,
    );
    const end = document.querySelector("footer")!.offsetTop - innerHeight;
    const frames = { drawn: 0, copies: 0, grounds: [] as string[] };
    for (const to of [end, 0, end]) {
      const from = scrollY;
      const start = performance.now();
      for (let at = 0; at < 1;) {
        await new Promise((frame) => requestAnimationFrame(frame));
        at = Math.min(1, (performance.now() - start) / 600);
        window.scrollTo({ top: from + (to - from) * at, behavior: "instant" });
        frames.drawn += 1;
        if (copy!.getClientRects().length) frames.copies += 1;
        const ground = bar!.dataset.ground!;
        if (ground !== frames.grounds.at(-1)) frames.grounds.push(ground);
      }
    }
    return frames;
  });
  expect(seen.drawn).toBeGreaterThan(10);
  expect(seen.copies, "frames with a second bar").toBe(0);
  // Never without a colour, and never flickering through the page's many edges.
  expect(new Set(seen.grounds)).not.toContain(undefined);
  expect(seen.grounds.length, seen.grounds.join(", ")).toBeLessThan(12);
  const { dark, light } = await page.goto("/visit").then(() => places(page));
  for (const [y, ground] of [
    [dark, "dark"],
    [light, "light"],
  ] as const) {
    await scrollTo(page, y);
    await expect(bar(page)).toHaveAttribute("data-ground", ground);
  }
});

// The hardware's rows on the homepage: on a phone the open one holds its
// picture, so a press moves the dark ground in a page that may not have grown.
test("follows the hardware's picture to the row that opens", async ({ page, isMobile }) => {
  test.skip(!isMobile, "from lg the picture keeps its place");
  await open(page, "/");
  const row = page.locator("section:has(#hardware) details").nth(2);
  await row.locator("summary").tap();
  await expect(row).toHaveAttribute("open", "");
  const under = (el: Element) =>
    el.getBoundingClientRect().top -
    document.querySelector("[data-site-nav]")!.getBoundingClientRect().top;
  // The bar in the middle of the picture, then over the shut rows under it.
  const middle = await row.locator("img").evaluate(under);
  const tall = (await row.locator("img").boundingBox())!.height;
  const y = await page.evaluate(() => window.scrollY);
  for (const at of [y + middle + tall / 2, y + middle + tall + 200]) {
    await scrollTo(page, at);
    const { ratio, at: where } = await read(page);
    expect(ratio, `${where}, ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(floor(isMobile));
  }
});

// The ring is the real control's, which the copy would cover.
test("turns whole under the keyboard's focus, so its ring is seen", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has no Tab");
  await open(page, "/visit");
  await scrollTo(page, (await places(page)).dark);
  await page.locator('[data-site-nav] nav > ul > li > a[href="/packages"]').focus();
  await expect(bar(page)).toHaveAttribute("data-ground", "dark");
  await expect(copy(page)).toHaveCSS("opacity", "0");
});

// Firefox has no scroll timeline to move the cut on. There the whole bar turns
// with whatever lies under it.
test("turns whole where CSS cannot follow the scroll", async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    const real = CSS.supports.bind(CSS) as (...args: string[]) => boolean;
    CSS.supports = (...args: string[]) => !/scroll\(/.test(args.join()) && real(...args);
  });
  await open(page, "/visit");
  await withoutScrollTimelines(page);
  const { dark, light } = await places(page);
  for (const [y, ground] of [
    [dark, "dark"],
    [light, "light"],
    [dark, "dark"],
  ] as const) {
    await scrollTo(page, y);
    await expect(bar(page)).toHaveAttribute("data-ground", ground);
    await expect(copy(page)).toHaveCSS("opacity", "0");
    await scrollTo(page, y);
    const { ratio, at } = await read(page);
    expect(ratio, `${at} over ${ground}, ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
      floor(isMobile),
    );
  }
});

test("says nothing twice: the copy is hidden from a screen reader and takes no press", async ({
  page,
}) => {
  await open(page, "/visit");
  await expect(copy(page)).toHaveAttribute("aria-hidden", "true");
  await expect(copy(page)).toHaveAttribute("inert", "");
  await expect(copy(page)).toHaveCSS("pointer-events", "none");
});

// The system draws the bar there, in its own colours.
test("draws no copy under forced colours @forced-colors", async ({ page }) => {
  await open(page, "/visit");
  await scrollTo(page, (await places(page)).dark);
  await expect(copy(page)).toBeHidden();
  await expect(copy(page)).toHaveCSS("display", "none");
});
