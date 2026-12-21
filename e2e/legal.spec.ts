import { test, expect, type Page } from "./fixtures";
import { expectAccessible, expectHydrated, expectNoEmDash, withConsentDecided } from "./checks";

// Every legal page shares one layout, so they share one suite. The ToC
// assertions run only on desktop — below lg the rail is not rendered at all
// (a fixed rail would eat a phone screen), and the document's own headings are
// the navigation there.

const PAGES = [
  { path: "/privacy", heading: "Privacy Policy", sections: 12 },
  { path: "/terms", heading: "Terms and Conditions", sections: 15 },
  { path: "/accessibility", heading: "Accessibility statement", sections: 5 },
] as const;

// Every scroll below is `behavior: "instant"`. These pages set
// `scroll-behavior: smooth` on <html> (globals.scss), which makes a plain
// window.scrollTo asynchronous — an immediate measurement then reads the
// position the page is animating FROM, not the one it is going to, and the
// assertion fails for a timing reason rather than a real one. The smooth
// behaviour itself is covered by the ToC click test, which does not opt out.

/** True when the viewport is at or above the lg breakpoint, where the rail shows. */
async function isDesktop(page: Page) {
  return page.evaluate(() => window.matchMedia("(min-width: 1024px)").matches);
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
      await page.goto(path);
      if (!(await isDesktop(page))) test.skip();

      const links = page.locator('nav[aria-label$="sections"] a');
      await expect(links).toHaveCount(sections);

      // A ToC entry pointing at an id that does not exist is the failure mode
      // this guards: the rail and the headings are generated from one array, and
      // this proves the two stayed in step in the rendered DOM.
      const hrefs = await links.evaluateAll((els) =>
        els.map((el) => (el as HTMLAnchorElement).getAttribute("href") ?? ""),
      );
      for (const href of hrefs) {
        expect(href.startsWith("#")).toBe(true);
        await expect(page.locator(`h2${href}`)).toHaveCount(1);
      }
    });

    test("the active entry follows the scroll position", async ({ page }) => {
      await page.goto(path);
      if (!(await isDesktop(page))) test.skip();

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
      await page.goto(path);
      if (!(await isDesktop(page))) test.skip();

      const active = page.locator('nav[aria-label$="sections"] a[data-active="true"]');

      // Walk each heading to its reading position and check the rail agrees.
      // The weaker "it changed by the bottom of the page" assertion above passed
      // while the rail was in fact stuck on section 1 for the whole document —
      // an IntersectionObserver stops reporting headings far above the viewport,
      // so the original accumulated-state tracking silently never advanced. This
      // is the test that catches that.
      //
      // Deliberately not the last section: the final headings sit within the
      // bottom viewport-height of the document, so the page cannot scroll far
      // enough to bring them to the reading line and an earlier section stays
      // active — correctly. Mid-document sections are what this can assert.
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

        // Wait for the rail to settle on this section rather than reading it
        // immediately: the observer callback lands a frame or two after the
        // scroll, so an instant read catches the previous section and fails for
        // a timing reason rather than a real one.
        await expect(page.locator(`nav[aria-label$="sections"] a[href="${id}"]`)).toHaveAttribute(
          "data-active",
          "true",
        );
        await expect(active).toHaveCount(1);

        // The rail entry renders as "<number><label>" via a CSS counter, and
        // some labels are abbreviated, so compare the rail's label against the
        // heading text with both stripped to letters only.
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
      await page.goto(path);
      if (!(await isDesktop(page))) test.skip();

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
      await page.goto(path);
      if (!(await isDesktop(page))) test.skip();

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

      // The rail must never extend past the article it belongs to. It used to
      // be position:fixed, so it stayed pinned over the footer and was hidden
      // only by paint order — this is the assertion that catches a regression
      // back to that.
      expect(overhang).toBeLessThanOrEqual(1);
    });

    test("the whole ToC stays on screen while reading", async ({ page }) => {
      await page.goto(path);
      if (!(await isDesktop(page))) test.skip();

      // Every entry must be reachable without scrolling the rail off the top or
      // bottom of the viewport. The rail is sized to its content and sticks at
      // the top rather than centring: a full-viewport box that centred itself
      // started below the fold on first paint (the article begins under the
      // header), leaving the last entries unreachable until the reader scrolled.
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
      await page.goto(path);
      if (!(await isDesktop(page))) test.skip();

      // At the top of the page, before any scrolling — this is the regression
      // that hid the last ToC entries behind the fold.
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

      // The rail sits beside the prose rather than pushing it right, so the
      // prose lands on the page's own centre line. Tolerance covers the
      // sub-pixel difference between the measure cap and the column width.
      expect(Math.abs(offCentre)).toBeLessThan(24);
    });

    test("the ToC rail never leaves the screen", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "Desktop Chrome", "desktop layout only");
      // One load, then resize: the layout is pure CSS, so a reload per width
      // would only add page loads to a suite that already runs three device
      // profiles.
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
  phone: "+971 54 375 5150",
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
// so there the next column has to show, or nothing says there is one.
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
        return {
          label: label / scroller.clientWidth,
          hidden: scroller.scrollWidth - scroller.clientWidth,
        };
      }),
    );
    expect(tables).toHaveLength(4);
    for (const { label, hidden } of tables) {
      expect(label).toBeLessThan(isMobile ? 0.6 : 0.4);
      if (!isMobile) expect(hidden).toBe(0);
    }
  });
}

// The list is a little taller than its space on a laptop's screen, and keeping
// its current entry in view used to scroll the page as well: End stopped some
// 530px short of the foot, and going backwards from the top the footer's last
// link took focus off the screen (WCAG 2.4.7, checklist 192).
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

  // In one step, so that the last entry is marked with the page already at its
  // foot. The End key glides there, and on some runs the entry was marked early
  // enough on the way to hide the fault.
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
