import { ui } from "../src/content/ui";
import { expectAccessible, expectHydrated, withConsentDecided } from "./checks";
import { expect, test, type Locator, type Page } from "./fixtures";

/**
 * Whichever picture opens a solution's page stays as its picture (Shivanshu,
 * 2026-12-21): a card of the homepage's hero strip, or the open row of its
 * hardware. The card's own photograph grows into the page's in one view
 * transition, and is kept for as long as the visit lasts: through back and
 * forward, and never past another way in, a reload or a new tab, which have
 * the Solutions menu's (e2e/solutions.spec.ts, e2e/page-fade.spec.ts).
 *
 * What the pictures do to the nav's words is e2e/nav-dark-ground.spec.ts's.
 */

const picture = (page: Page) => page.locator("[data-solution-picture] img");

/** The file under the image optimiser's address, whatever size it was asked at. */
const file = (image: Locator) =>
  image.evaluate((img: HTMLImageElement) => new URL(img.src).searchParams.get("url") ?? img.src);

/** Counts the view transitions the page starts and how they end. */
async function watchTransitions(page: Page) {
  await page.addInitScript(() => {
    const told = { started: 0, finished: 0, errors: [] as string[] };
    Object.assign(window, { __opening: told });
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = ((arg: Parameters<typeof start>[0]) => {
      told.started += 1;
      const transition = start(arg);
      transition.ready.catch((error: unknown) => told.errors.push(String(error)));
      transition.finished.then(() => (told.finished += 1));
      return transition;
    }) as typeof document.startViewTransition;
  });
}
const transitions = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __opening: { started: number; finished: number; errors: string[] } })
        .__opening,
  );

/** Nothing the opening named or marked is left behind. */
async function expectSettled(page: Page) {
  await expect(page.locator("html")).not.toHaveAttribute("data-solution-opening");
  await expect(page.locator("html")).not.toHaveAttribute("data-solution-leaving");
  const named = await page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLElement>("*")].filter((el) => el.style.viewTransitionName)
        .length,
  );
  expect(named).toBe(0);
}

/**
 * The strip stopped where it is, so a card holds still under the press. Under
 * reduced motion it never moves, and has no button to stop it.
 */
async function strip(page: Page, lang: "en" | "ar") {
  await page.locator("[data-hero-strip]").scrollIntoViewIfNeeded();
  const pause = page.getByRole("button", { name: ui(lang).pauseImages });
  if (await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) {
    await expect(pause).toHaveCount(0);
  } else {
    await pause.click();
    await expect(pause).toHaveAttribute("aria-pressed", "true");
  }
  // The strip glides to a stop with the page.
  const track = page.locator("[data-hero-strip] ul").first();
  let last = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify(await track.boundingBox());
      const still = now === last;
      last = now;
      return still;
    })
    .toBe(true);
  // The card nearest the screen's middle, whichever copy it is in: a phone can
  // stop with none whole on it.
  const at = await page.locator("[data-hero-strip] li").evaluateAll((cards) => {
    const off = cards.map((card) => {
      const { left, right } = card.getBoundingClientRect();
      return card.closest("[inert]") ? Infinity : Math.abs((left + right - innerWidth) / 2);
    });
    return off.indexOf(Math.min(...off));
  });
  return page.locator("[data-hero-strip] li").nth(at);
}

/** A row further down than the first, opened, with its button in reach. */
async function row(page: Page) {
  const wanted = page.locator("section:has(#hardware) details").nth(3);
  await wanted.locator("summary").scrollIntoViewIfNeeded();
  await wanted.locator("summary").click();
  await expect(wanted).toHaveAttribute("open", "");
  await expect(wanted.getByRole("link")).toBeVisible();
  return wanted;
}

for (const lang of ["en", "ar"] as const) {
  const home = lang === "ar" ? "/ar" : "/";
  const start = async (page: Page, from: "strip" | "hardware") => {
    await withConsentDecided(page);
    await watchTransitions(page);
    await page.goto(home);
    await expectHydrated(page);
    const card = from === "strip" ? await strip(page, lang) : await row(page);
    const image = card.locator("img");
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBeGreaterThan(0);
    const link = card.getByRole("link", { includeHidden: true });
    return {
      card,
      link,
      href: (await link.getAttribute("href"))!,
      src: await file(image),
      alt: (await image.getAttribute("alt"))!,
    };
  };

  for (const from of ["strip", "hardware"] as const) {
    test.describe(`a solution opened from the ${from}, ${lang}`, () => {
      test("grows that picture into the page's, where it stays", async ({ page }) => {
        const { link, href, src, alt } = await start(page, from);
        expect(href).toMatch(lang === "ar" ? /^\/ar\/solutions\// : /^\/solutions\//);
        await link.click();
        await expect(page).toHaveURL(new RegExp(`${href}$`));
        await expect(picture(page)).toHaveAttribute("alt", alt);
        expect(await file(picture(page))).toBe(src);

        // One opening, all the way, with nothing left named; and the picture
        // it left is the page's own, not a layer that goes with it.
        await expect.poll(async () => (await transitions(page)).finished).toBe(1);
        expect(await transitions(page)).toEqual({ started: 1, finished: 1, errors: [] });
        await expectSettled(page);
        expect(await file(picture(page))).toBe(src);
        await expect(picture(page)).toBeVisible();
      });

      test("keeps it through back and forward, and lets it go on a reload", async ({ page }) => {
        const { link, href, src } = await start(page, from);
        await link.click();
        await expect(page).toHaveURL(new RegExp(`${href}$`));
        await expect.poll(async () => (await transitions(page)).finished).toBe(1);

        await page.goBack();
        await expect(page.locator("[data-hero-strip]")).toBeAttached();
        await page.goForward();
        await expect(page).toHaveURL(new RegExp(`${href}$`));
        await expect.poll(() => file(picture(page))).toBe(src);

        // A full load is anyone's: a refresh, a shared link, search.
        await page.reload();
        await expectHydrated(page);
        expect(await file(picture(page))).not.toBe(src);
      });

      test("gives way to the menu's picture by any other way in", async ({ page }) => {
        const { link, href, src } = await start(page, from);
        await link.click();
        await expect(page).toHaveURL(new RegExp(`${href}$`));
        await expect.poll(async () => (await transitions(page)).finished).toBe(1);

        // Away by the footer and back by it, with no page loaded in between.
        const footer = page.locator("footer");
        const elsewhere = lang === "ar" ? "/ar/faq" : "/faq";
        await footer.locator(`a[href="${elsewhere}"]`).first().click();
        await expect(page).toHaveURL(new RegExp(`${elsewhere}$`));
        await footer.locator(`a[href="${href}"]`).first().click();
        await expect(page).toHaveURL(new RegExp(`${href}$`));
        await expect(picture(page)).toBeVisible();
        expect(await file(picture(page))).not.toBe(src);
        expect((await transitions(page)).started).toBe(1);
      });

      test("has the same picture with no movement under reduced motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        const { link, href, src } = await start(page, from);
        await link.click();
        await expect(page).toHaveURL(new RegExp(`${href}$`));
        await expect.poll(() => file(picture(page))).toBe(src);
        expect((await transitions(page)).started).toBe(0);
        await expectSettled(page);
      });
    });
  }

  test(`opens from the keyboard too, and lands at the page's content, ${lang}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a keyboard");
    const { link, href, src } = await start(page, "hardware");
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect.poll(async () => (await transitions(page)).finished).toBe(1);
    expect(await file(picture(page))).toBe(src);
    // Not left on a button that has gone, nor at the page's foot.
    await expect(page.locator("main")).toBeFocused();
    await expectSettled(page);
  });

  test(`passes axe with the picture it was opened with, ${lang}`, async ({ page }) => {
    const { link, href, src } = await start(page, "hardware");
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect.poll(async () => (await transitions(page)).finished).toBe(1);
    expect(await file(picture(page))).toBe(src);
    await expectAccessible(page);
  });
}

test("leaves a click meant for a new tab to the browser, with the menu's picture there", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, "a modifier key");
  await withConsentDecided(page);
  await watchTransitions(page);
  await page.goto("/");
  await expectHydrated(page);
  const open = await row(page);
  const src = await file(open.locator("img"));
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    open.getByRole("link").click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await tab.waitForLoadState();
  await expect(picture(tab)).toBeVisible();
  expect(await file(picture(tab))).not.toBe(src);
  await expect(page).toHaveURL(/\/$/);
  expect((await transitions(page)).started).toBe(0);
});
