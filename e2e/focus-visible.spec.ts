import { test, expect, type Page } from "./fixtures";
import { bannerHere, expectHydrated, withConsentDecided } from "./checks";

/**
 * Focus is never hidden behind a fixed or sticky bar (WCAG 2.4.11 Focus Not
 * Obscured, Accessibility System §5). Walk a page with Tab and with Shift+Tab
 * and, at every stop, hit-test the focused element: at its centre and four
 * inset points, is it the thing on top? 2.4.11 (AA) fails only when none of
 * them is: the element is entirely hidden. Partly hidden is 2.4.12 (AAA), not
 * adopted, and not asserted.
 *
 * Both ways, because each finds its own faults: forwards a control comes in at
 * the screen's foot, backwards at its head, under whatever is stuck there. The
 * comparison table's heading row hid controls on an ordinary desktop, and only
 * backwards (checklist 189).
 */

async function focusReport(page: Page) {
  return page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || active === document.body) return "end" as const;
    // A native radio is drawn as the tile round it, which is what is looked for.
    const el = (active.matches("[type=radio]") && active.closest("label")) || active;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    const inset = 2;
    const points = [
      [(r.left + r.right) / 2, (r.top + r.bottom) / 2],
      [r.left + inset, r.top + inset],
      [r.right - inset, r.top + inset],
      [r.left + inset, r.bottom - inset],
      [r.right - inset, r.bottom - inset],
    ].filter(([x, y]) => x! >= 0 && y! >= 0 && x! < innerWidth && y! < innerHeight);
    const visible = points.filter(([x, y]) => {
      const top = document.elementFromPoint(x!, y!);
      return top !== null && (top === el || el.contains(top) || top.contains(el));
    }).length;
    return {
      label: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`,
      onScreen: points.length > 0,
      visible,
    };
  });
}

/** Every control the key reaches from here to the page's end, and each one that
 *  could not be seen when focus came to it. */
async function walk(page: Page, key: "Tab" | "Shift+Tab") {
  const problems: string[] = [];
  let checked = 0;
  for (let stop = 0; stop < 160; stop += 1) {
    await page.keyboard.press(key);
    let report = await focusReport(page);
    if (report === "end") break;
    if (!report) continue;
    checked += 1;
    if (report.visible > 0) continue;
    // A second look: the chat and the nav fade as the page scrolls under them.
    await page.waitForTimeout(300);
    report = await focusReport(page);
    if (report === "end" || !report || report.visible > 0) continue;
    problems.push(`${report.label} is ${report.onScreen ? "entirely hidden" : "off screen"}`);
  }
  return { checked, problems };
}

/**
 * Chromium only. Playwright's WebKit, in phone emulation, does not reliably
 * scroll a Tab-focused element into view at all (measured 2026-09-27: the
 * message field left at y=700 in a 681px viewport, with no banner and no bar
 * in the way), so a failure there cannot be told apart from the emulator.
 * Whether real Safari with a keyboard behaves is a manual check: done on real
 * devices before launch (Shivanshu, 2026-11-20), and again in 2.1.0's
 * responsiveness sweep (docs/updates/2.1.0.md).
 */
test.skip(
  ({ browserName }) => browserName === "webkit",
  "WebKit emulation does not scroll Tab focus into view; checked by hand on a real iPhone",
);

for (const route of ["/privacy", "/contact", "/faq", "/", "/packages", "/ar/packages"])
  for (const key of ["Tab", "Shift+Tab"] as const)
    test(`no ${key} stop on ${route} is entirely hidden`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.goto(route);
      await expectHydrated(page);
      await bannerHere(page);
      const { checked, problems } = await walk(page, key);
      expect(problems).toEqual([]);
      expect(checked, `${key} stops checked`).toBeGreaterThan(30);
    });

// The comparison table's heading row sticks to the screen's head, over the
// controls of the rows below it. Backwards from the footer, the way a control
// comes in under it: on a desktop and a phone with nothing else in the way, and
// on a short screen, where the row does not stick at all.
test.describe("the comparison table's heading row", () => {
  test.skip(({ isMobile }) => isMobile, "sets its own screens, once");

  for (const route of ["/packages", "/ar/packages"])
    for (const [width, height] of [
      [1440, 900],
      [1280, 600],
      [1280, 400],
      [844, 390],
      [402, 874],
      [402, 700],
    ] as const)
      test(`hides no control on ${route} at ${width} by ${height}`, async ({ page }) => {
        test.setTimeout(90_000);
        await page.setViewportSize({ width, height });
        await withConsentDecided(page);
        await page.goto(route);
        await expectHydrated(page);
        await page.locator("footer a").first().focus();
        const { checked, problems } = await walk(page, "Shift+Tab");
        expect(problems).toEqual([]);
        expect(checked, "stops checked").toBeGreaterThan(30);
      });

  test("sticks on a screen with room for it, and stays in its place on a short one", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await page.goto("/packages");
    await expectHydrated(page);
    const table = page.locator("[data-pricing-comparison] h2 + div");
    for (const [height, stuck] of [
      [900, true],
      [512, true],
      [511, false],
      [390, false],
    ] as const) {
      await page.setViewportSize({ width: 1280, height });
      const { top, position } = await table.evaluate((el) => {
        window.scrollTo({
          top: el.getBoundingClientRect().top + scrollY + 800,
          behavior: "instant",
        });
        const head = el.firstElementChild!;
        return {
          top: head.getBoundingClientRect().top,
          position: getComputedStyle(head).position,
        };
      });
      expect(position, `at ${height}px tall`).toBe(stuck ? "sticky" : "static");
      if (stuck) expect(top, `at ${height}px tall`).toBe(0);
      else expect(top, `at ${height}px tall`).toBeLessThan(-400);
    }
  });
});

// With the cookie banner up a short screen has nothing left to scroll a control
// into: the banner took all but a strip of it, and pushed back-to-top and the
// chat off its head, still focusable (checklist 190). So there it stands aside
// while the keyboard is in the page. 320 by 256 is a desktop at 400% zoom, 640
// by 360 at 200%, 844 by 331 a phone on its side with its browser's bar.
test.describe("with the cookie banner up on a short screen", () => {
  test.skip(({ isMobile }) => isMobile, "sets its own screens, once");

  for (const route of ["/packages", "/contact", "/ar/contact", "/visit"])
    for (const [width, height] of [
      [320, 256],
      [640, 360],
      [844, 331],
      [911, 420],
      [1280, 480],
    ] as const)
      test(`no stop on ${route} is hidden at ${width} by ${height}, either way`, async ({
        page,
      }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height });
        for (const key of ["Tab", "Shift+Tab"] as const) {
          await page.goto(route);
          await expectHydrated(page);
          await bannerHere(page);
          const { checked, problems } = await walk(page, key);
          expect(problems, key).toEqual([]);
          expect(checked, `${key} stops checked`).toBeGreaterThan(30);
        }
      });

  for (const route of ["/visit", "/ar/visit"])
    test(`every choice on the form at ${route} can be seen with the arrow keys`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 256 });
      await page.goto(route);
      await expectHydrated(page);
      await bannerHere(page);
      const on = page.locator("main form [data-keep-clear] [type=submit]");
      await page.locator("#name").fill("Amal Haddad");
      await page.locator("#phone").fill("0501234567");
      await on.press("Enter");
      await page.locator("#community").fill("Al Barari");
      await page.locator("#unit").fill("Villa 24");
      await page.locator("#street").fill("Golf Place");
      const walked: string[] = [];
      for (const step of [3, 4]) {
        await on.press("Enter");
        const radios = page.locator("main form [type=radio]:enabled");
        const groups = await radios.evaluateAll((all) => [
          ...new Set(
            (all as HTMLInputElement[])
              .filter((radio) => radio.closest("label")!.checkVisibility())
              .map((radio) => radio.name),
          ),
        ]);
        expect(groups.length, `groups in step ${step}`).toBeGreaterThan(0);
        for (const name of groups) {
          const group = page.locator(`main form [name="${name}"]:enabled`);
          await group.first().focus();
          walked.push(name);
          for (let i = await group.count(); i > 0; i -= 1) {
            const where = `step ${step}, ${name}, ${i} from the end`;
            await expect
              .poll(
                async () => {
                  const report = await focusReport(page);
                  return report && report !== "end" ? report.visible : 0;
                },
                { message: where },
              )
              .toBeGreaterThan(0);
            await page.keyboard.press("ArrowRight");
          }
        }
      }
      // By name, not by how many: the days left in a month are fewer each day,
      // and a count of them failed on the 21st. The stage is a slider.
      expect(walked).toEqual(["propertyType", "automation", "day", "time"]);
    });

  // The walks above hit-test, and a press goes through a banner that stands
  // aside. This is that it cannot be seen either, and that it is not gone.
  test("the banner stands aside for the page's controls and comes back for its own", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await page.goto("/contact");
    await expectHydrated(page);
    await bannerHere(page);
    const banner = page.locator("[data-consent-banner]");
    await expect(banner).toHaveCSS("opacity", "1");

    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.locator("body > :not([data-consent-banner]) :focus")).toHaveCount(1);
    await expect(banner).toHaveCSS("opacity", "0");

    // An Escape meant for the page is not an answer to a question unseen.
    await page.keyboard.press("Escape");
    await expect(banner).toHaveCSS("opacity", "0");

    // Its own buttons are still the page's last stops, and bring it back.
    const last = banner.getByRole("button").last();
    for (let i = 0; i < 100 && !(await last.evaluate((el) => el.matches(":focus"))); i += 1)
      await page.keyboard.press("Tab");
    await expect(last).toBeFocused();
    await expect(banner).toHaveCSS("opacity", "1");

    // A press on the page is not the keyboard, so it stays for a mouse.
    await page.mouse.click(4, 4);
    await expect(banner).toHaveCSS("opacity", "1");
    await banner.getByRole("button", { name: "Decline" }).click();
    await expect(banner).toHaveCount(0);
  });

  test("with room for both, the banner stays where it is", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 512 });
    await page.goto("/contact");
    await expectHydrated(page);
    await bannerHere(page);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.waitForTimeout(600);
    await expect(page.locator("[data-consent-banner]")).toHaveCSS("opacity", "1");
  });

  // The card is capped at the screen, and what did not fit was cut off with no
  // way to it but the Tab key: at 400% zoom that was every answer.
  test("a mouse can reach every answer, however little of the banner fits", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 256 });
    await page.goto("/contact");
    await expectHydrated(page);
    await bannerHere(page);
    const decline = page.locator("[data-consent-banner]").getByRole("button", { name: "Decline" });
    const card = (await page.locator("[data-consent-banner]").boundingBox())!;
    await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
    await page.mouse.wheel(0, 400);
    await expect
      .poll(async () => {
        const box = (await decline.boundingBox())!;
        return box.y + box.height <= card.y + card.height;
      })
      .toBe(true);
    const box = (await decline.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.locator("[data-consent-banner]")).toHaveCount(0);
  });
});
