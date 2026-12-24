import { test, expect, type Page } from "./fixtures";
import { expectAccessible, expectHydrated, expectNoEmDash, withConsentDecided } from "./checks";

// Every legal page shares one layout, so one suite. The ToC is checked from lg only:
// below it the rail is not rendered, and the headings are the navigation.

const PAGES = [
  { path: "/privacy", heading: "Privacy Policy", sections: 12 },
  { path: "/terms", heading: "Terms and Conditions", sections: 15 },
  { path: "/accessibility", heading: "Accessibility statement", sections: 5 },
] as const;

// Every scroll below is `behavior: "instant"`: under `scroll-behavior: smooth` a plain
// scrollTo is asynchronous and a measurement reads where the page is animating from.
// The smooth scroll itself is the ToC click test's.

/** The page, skipped below lg, where the rail is not rendered. */
async function openWithRail(page: Page, path: string) {
  await page.goto(path);
  if (!(await page.evaluate(() => window.matchMedia("(min-width: 1024px)").matches))) test.skip();
}

for (const { path, heading, sections } of PAGES) {
  test.describe(path, () => {
    test("loads with a single h1", async ({ page }) => {
      await page.goto(path);
      const h1 = page.locator("h1");
      await expect(h1).toHaveCount(1);
      await expect(h1).toHaveText(heading);
    });

    test("passes axe accessibility checks", async ({ page }) => {
      await page.goto(path);
      await expectAccessible(page);
    });

    test("every ToC entry resolves to a real heading", async ({ page }) => {
      await openWithRail(page, path);

      const links = page.locator('nav[aria-label$="sections"] a');
      await expect(links).toHaveCount(sections);

      // An entry pointing at an id that does not exist: rail and headings stay in step.
      const hrefs = await links.evaluateAll((els) =>
        els.map((el) => (el as HTMLAnchorElement).getAttribute("href") ?? ""),
      );
      for (const href of hrefs) {
        expect(href.startsWith("#")).toBe(true);
        await expect(page.locator(`h2${href}`)).toHaveCount(1);
      }
    });

    test("the active entry follows the scroll position", async ({ page }) => {
      await openWithRail(page, path);

      const active = page.locator('nav[aria-label$="sections"] a[data-active="true"]');

      // At the top of the document the first section is active, before any
      // heading has reached the reading line.
      await expect(active).toHaveCount(1);
      const first = await active.textContent();

      await page.evaluate(() =>
        window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" as ScrollBehavior }),
      );
      await expect(active).toHaveCount(1);
      await expect(active).not.toHaveText(first ?? "");
    });

    test("the active entry matches the section actually on screen", async ({ page }) => {
      await openWithRail(page, path);

      const active = page.locator('nav[aria-label$="sections"] a[data-active="true"]');

      // Each heading walked to its reading position: the test above passed while the
      // rail was stuck on section 1 (an observer stops reporting headings far above).
      // Not the last section, which can never scroll up to the reading line.
      for (const index of [2, Math.floor(sections / 2)]) {
        const id = await page
          .locator('nav[aria-label$="sections"] a')
          .nth(index)
          .getAttribute("href");
        const selector = `h2${id}`;

        // Skip any heading the document is too short to scroll into position.
        const reachable = await page.locator(selector).evaluate((el) => {
          const target = el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3;
          const max = document.documentElement.scrollHeight - window.innerHeight;
          if (target > max) return false;
          window.scrollTo({ top: target, behavior: "instant" as ScrollBehavior });
          return true;
        });
        if (!reachable) continue;

        // Waited for: the observer lands a frame or two after the scroll.
        await expect(page.locator(`nav[aria-label$="sections"] a[href="${id}"]`)).toHaveAttribute(
          "data-active",
          "true",
        );
        await expect(active).toHaveCount(1);

        // Letters only: the rail numbers by a CSS counter and abbreviates some labels.
        const words = (s: string) =>
          s
            .toLowerCase()
            .replace(/[^a-z ]/g, "")
            .trim();
        const railLabel = words((await active.textContent()) ?? "");
        const headingText = words((await page.locator(selector).textContent()) ?? "");

        expect(headingText).toContain(railLabel);
      }
    });

    test("clicking a ToC entry scrolls its heading into view", async ({ page }) => {
      await openWithRail(page, path);

      const link = page.locator('nav[aria-label$="sections"] a').nth(4);
      const href = await link.getAttribute("href");
      await link.click();

      const target = page.locator(`h2${href}`);
      await expect(target).toBeInViewport();

      // scroll-margin-block-start must keep the heading clear of the fixed nav
      // — landing it under the capsule is the bug this catches.
      const top = await target.evaluate((el) => el.getBoundingClientRect().top);
      expect(top).toBeGreaterThan(0);
    });

    test("no em dashes in the visible copy", async ({ page }) => {
      await page.goto(path);
      await expectNoEmDash(page.locator("main"));
    });

    // The first heading sat straight under the opening paragraphs, as if it
    // ended them (2026-12-12). Each section after anything stands 64px off it.
    test("every section heading after other copy stands 64px clear of it", async ({ page }) => {
      await page.goto(path);
      const gaps = await page
        .locator("article section")
        .evaluateAll((all) =>
          all
            .filter((el) => el.previousElementSibling)
            .map((el) =>
              Math.round(
                el.getBoundingClientRect().top -
                  el.previousElementSibling!.getBoundingClientRect().bottom,
              ),
            ),
        );
      expect(gaps.length).toBeGreaterThan(0);
      for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(64);
    });

    test("the ToC stops at the end of the article", async ({ page }) => {
      await openWithRail(page, path);

      // All the way down, where the footer owns the screen.
      await page.evaluate(() =>
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant" as ScrollBehavior,
        }),
      );
      await page.waitForTimeout(100);

      const overhang = await page.evaluate(() => {
        const toc = document.querySelector('nav[aria-label$="sections"]')!.getBoundingClientRect();
        const article = document.querySelector("article")!.getBoundingClientRect();
        return toc.bottom - article.bottom;
      });

      // Never past its article: once position:fixed, it stayed pinned over the footer.
      expect(overhang).toBeLessThanOrEqual(1);
    });

    test("the whole ToC stays on screen while reading", async ({ page }) => {
      await openWithRail(page, path);

      // Every entry on screen: a full-height rail that centred itself started below the
      // fold, its last entries out of reach until the reader scrolled.
      const box = await page.evaluate(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo({ top: Math.round(max * 0.5), behavior: "instant" as ScrollBehavior });
        const r = document.querySelector('nav[aria-label$="sections"]')!.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, vh: window.innerHeight };
      });

      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(box.vh + 1);
    });

    test("the ToC is fully visible without scrolling", async ({ page }) => {
      await openWithRail(page, path);

      // At the top, before any scrolling: the regression that hid the last entries.
      const box = await page.evaluate(() => {
        const r = document.querySelector('nav[aria-label$="sections"]')!.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, vh: window.innerHeight };
      });

      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(box.vh + 1);
    });

    // Resizes the viewport, so desktop-only: the mobile profiles run with
    // isMobile set, where setViewportSize does not reliably apply.
    test("the prose column is optically centred on a wide desktop", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "Desktop Chrome", "desktop layout only");
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);

      const offCentre = await page.evaluate(() => {
        const a = document.querySelector("article")!.getBoundingClientRect();
        return a.x + a.width / 2 - window.innerWidth / 2;
      });

      // The rail sits beside the prose rather than pushing it off the centre line.
      expect(Math.abs(offCentre)).toBeLessThan(24);
    });

    test("the ToC rail never leaves the screen", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "Desktop Chrome", "desktop layout only");
      // One load, then resize: the layout is pure CSS.
      await page.goto(path);
      for (const width of [1024, 1280, 1440, 1800]) {
        await page.setViewportSize({ width, height: 900 });
        const x = await page.evaluate(() => {
          const el = document.querySelector('nav[aria-label$="sections"]');
          return el ? el.getBoundingClientRect().x : 0;
        });
        expect(x, `rail off-screen at ${width}px`).toBeGreaterThanOrEqual(0);
      }
    });
  });
}

// The identity facts, asserted as literals on purpose: src/lib/contact.ts feeds
// both pages, and a change there must be a deliberate one that this notices.
const IDENTITY = {
  address: "The Iridium, 2nd Floor, Office 225, Umm Suqeim St, Al Barsha First, Dubai",
  email: "hello@smarthaus.ae",
  phone: "+971 50 919 7968",
};

for (const path of ["/privacy", "/terms"]) {
  test.describe(`${path} published facts`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(path);
    });

    test("is in search now that it is in effect", async ({ page }) => {
      await expect(page.locator('head meta[name="robots"]')).not.toHaveAttribute(
        "content",
        /noindex/,
      );
    });

    test("states the confirmed registered address, email and phone", async ({ page }) => {
      const main = page.locator("main");
      await expect(main).toContainText(IDENTITY.address);
      await expect(main).toContainText(IDENTITY.email);
      await expect(main).toContainText(IDENTITY.phone);
    });

    // Shivanshu, 2026-12-20: "keep the trade licence there and remove the SIRA number".
    // The register number is one a company has to state on its website (checklist 177).
    test("gives the trade licence and register numbers and not the SIRA one", async ({ page }) => {
      const main = page.locator("main");
      const row = (name: string) =>
        main.getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
      await expect(row("Trade licence number").getByRole("cell")).toHaveText("897839");
      await expect(row("Commercial Register Number").getByRole("cell")).toHaveText("1505109");
      await expect(main).not.toContainText(/SSP\s*\d/);
      await expect(main.getByRole("rowheader", { name: /SIRA/ })).toHaveCount(0);
    });

    test("never states the old wording of the address", async ({ page }) => {
      await expect(page.locator("main")).not.toContainText("The Iridium. Umm Suqeim");
    });

    test("shows no placeholder, every fact confirmed", async ({ page }) => {
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page.locator("main mark[data-placeholder]")).toHaveCount(0);
    });
  });
}

// A label kept on one line once took 622px of the column's 720, and pushed why we
// need the information out of sight (2026-12-20). On a phone the table scrolls,
// so there the next column has to show, or nothing says there is one; and
// since it scrolls, each column is most of the screen, cut plainly at its edge
// (Shivanshu, 2026-12-23: nobody saw there was a second).
for (const path of ["/privacy", "/ar/privacy"]) {
  test(`${path}: a table's labels leave room for the columns after them`, async ({
    page,
    isMobile,
  }) => {
    await page.goto(path);
    const tables = await page.locator("main table:has(thead)").evaluateAll((found) =>
      found.map((table) => {
        const scroller = table.parentElement!;
        const label = table.querySelector("tbody th")!.getBoundingClientRect().width;
        const box = scroller.getBoundingClientRect();
        const next = table.querySelector("thead th:nth-child(2)")!.getBoundingClientRect();
        const rtl = getComputedStyle(table).direction === "rtl";
        return {
          label: label / scroller.clientWidth,
          hidden: scroller.scrollWidth - scroller.clientWidth,
          // How much of the second column shows before the scroller's edge.
          next: (rtl ? next.right - box.left : box.right - next.left) / next.width,
          wide: next.width / innerWidth,
          // The shadows' four layers, parsed: one the engine refused leaves none.
          layers: getComputedStyle(scroller).backgroundImage.match(/gradient\(/g)?.length ?? 0,
        };
      }),
    );
    expect(tables).toHaveLength(4);
    for (const { label, hidden, next, wide, layers } of tables) {
      expect(label).toBeLessThan(isMobile ? 0.6 : 0.4);
      if (!isMobile) {
        expect(hidden).toBe(0);
        continue;
      }
      expect(layers).toBe(4);
      expect(wide).toBeGreaterThan(0.6);
      expect(next).toBeGreaterThan(0.3);
      expect(next).toBeLessThan(0.9);
    }
  });
}

// Keeping the list's current entry in view used to scroll the page too: End stopped
// 530px short of the foot, and backwards from the top the footer's last link took
// focus off the screen (WCAG 2.4.7, checklist 192).
test.describe("a contents list taller than its space", () => {
  test.use({ viewport: { width: 1366, height: 657 } });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "Desktop Chrome", "desktop layout only");
    await withConsentDecided(page);
    await page.goto("/privacy");
    await expectHydrated(page);
    const spare = await page
      .locator("nav ol:has([data-active])")
      .evaluate((list) => list.scrollHeight - list.clientHeight);
    expect(spare, "the list no longer scrolls here, so this proves nothing").toBeGreaterThan(0);
  });

  /** Once the last entry is marked and has come into the list, and the page
   *  has stopped: how far the page is from its foot. */
  async function settled(page: Page) {
    const last = page.locator("nav ol:has([data-active]) a").last();
    await expect(last).toHaveAttribute("data-active", "true");
    await expect
      .poll(() =>
        last.evaluate((link) => {
          const list = link.closest("ol")!.getBoundingClientRect();
          const entry = link.getBoundingClientRect();
          return entry.top >= list.top - 1 && entry.bottom <= list.bottom + 1;
        }),
      )
      .toBe(true);
    let at = -1;
    await expect
      .poll(
        async () => {
          const before = at;
          at = await page.evaluate(() => window.scrollY);
          return at === before;
        },
        { intervals: [400] },
      )
      .toBe(true);
    return page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY,
    );
  }

  // In one step, the page already at its foot when the last entry is marked: End's
  // glide marked it early enough on some runs to hide the fault.
  test("the page stays at its foot, and the list comes to its last entry", async ({ page }) => {
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
    );
    expect(await settled(page)).toBeLessThan(2);
  });

  test("End reaches the foot of the page", async ({ page }) => {
    await page.keyboard.press("End");
    expect(await settled(page)).toBeLessThan(2);
  });

  test("backwards from the top, the link that takes focus is on the screen", async ({ page }) => {
    // Past what floats over the page and comes after the footer, the chat.
    const link = page.locator("footer a:focus");
    for (let i = 0; i < 5 && !(await link.count()); i += 1) await page.keyboard.press("Shift+Tab");
    await settled(page);
    await expect(link).toHaveCount(1);
    await expect(link).toBeInViewport({ ratio: 1 });
  });
});

test.describe("/privacy says what the build does", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/privacy");
  });

  test("prints version 1.4.1", async ({ page }) => {
    await expect(page.locator("main")).toContainText("1.4.1");
  });

  // 2.1.0 runs on Cloudflare (Shivanshu, 2026-12-13): policy 1.2.0.
  test("names Cloudflare as the host, and Vercel nowhere", async ({ page }) => {
    const current = page.getByRole("table", { name: /currently processing/i });
    await expect(current.getByRole("rowheader", { name: "Cloudflare, Inc." })).toHaveCount(1);
    await expect(page.locator("main")).not.toContainText("Vercel");
  });

  test("lists the chat box's Meta, Upstash and Anthropic among the providers in use", async ({
    page,
  }) => {
    const current = page.getByRole("table", { name: /currently processing/i });
    const planned = page.getByRole("table", { name: /planned but not yet/i });
    for (const name of ["Meta (WhatsApp Business Platform)", "Upstash", "Anthropic (Claude)"]) {
      await expect(current.getByRole("rowheader", { name })).toHaveCount(1);
      await expect(planned.getByRole("rowheader", { name })).toHaveCount(0);
    }
  });

  test("says how long chats are kept, and that a person answers every message", async ({
    page,
  }) => {
    const main = page.locator("main");
    await expect(main).toContainText(
      "kept on our chat server for seven days after the last message",
    );
    await expect(main).toContainText("a person reads and answers every message");
    await expect(main).toContainText("Chats in the chat box");
  });

  test("lists Resend among the providers in use, and not among the planned ones", async ({
    page,
  }) => {
    const current = page.getByRole("table", { name: /currently processing/i });
    const planned = page.getByRole("table", { name: /planned but not yet/i });
    await expect(current.getByRole("rowheader", { name: "Resend" })).toHaveCount(1);
    await expect(planned.getByRole("rowheader", { name: "Resend" })).toHaveCount(0);
  });

  // Two since #90 (98c8ab2, checklist 100): Cloudflare's cf_clearance beside the
  // cookie choice.
  test("says the first essential cookie remembers the cookie choice", async ({ page }) => {
    const main = page.locator("main");
    await expect(main).toContainText(
      "There are two. The first remembers your cookie choice and is always active.",
    );
    await expect(main).not.toContainText("reject spam");
  });

  test("says which fields can be left blank, and which form does not need the phone", async ({
    page,
  }) => {
    const main = page.locator("main");
    await expect(main).toContainText("You can leave the fields marked optional blank");
    await expect(main).toContainText(
      "Every enquiry form requires it except the site visit form, where a phone number or an email address is enough",
    );
    await expect(main).not.toContainText("marked required");
  });
});
