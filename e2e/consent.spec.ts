import { test, expect, type Page } from "./fixtures";
import {
  bannerHere as waitForBanner,
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
} from "./checks";

/**
 * Cookie consent: the banner, the preferences panel and /cookie-preferences. Mostly legal
 * obligations (consent-content-deck.md, Legal System §6), so computed styles are measured:
 *   - the two decisions carry identical visual weight: a ghosted or shrunken Decline is a named
 *     dark pattern and a [Base] non-negotiable. "Choose what to share" answers nothing, so it
 *     may be quieter;
 *   - not a modal; preferences escapable WITHOUT deciding, by pointer and by key;
 *   - a decline is never re-prompted; Escape is not a decision and stores nothing;
 *   - withdrawal is as easy as consent, via a footer link on every page.
 */

const CONSENT_COOKIE = "smarthaus_consent";

/** The banner and the panel share one labelled region. */
const region = (page: Page) => page.getByRole("region", { name: "Cookie preferences" });

// Scoped to the action row, so `toHaveCount(0)` means "the banner stage is gone", not "no such
// button anywhere": the stage-switch tests rest on that.
const bannerButton = (page: Page, name: string) =>
  region(page).locator('[class*="actions"]').getByRole("button", { name, exact: true });

/** Accept, Decline and "Choose what to share", in that order, as they are drawn. */
const choices = async (page: Page) => {
  await waitForBanner(page);
  return page.locator('[data-consent-banner] [class*="actions"] button').evaluateAll((all) =>
    all.map((button) => {
      const { top, bottom, width, height } = button.getBoundingClientRect();
      const words = document.createRange();
      words.selectNodeContents(button);
      return {
        ...Object.fromEntries(
          Object.entries({ top, bottom, width, height }).map(([k, v]) => [k, Math.round(v)]),
        ),
        lines: new Set([...words.getClientRects()].map((r) => Math.round(r.top))).size,
        // What is left of the button beside its words.
        spare: width - words.getBoundingClientRect().width,
      } as Record<"top" | "bottom" | "width" | "height" | "lines" | "spare", number>;
    }),
  );
};

async function showBanner(page: Page, path = "/") {
  await page.goto(path);
  await waitForBanner(page);
}

const readCookie = async (page: Page) => {
  const cookies = await page.context().cookies();
  return cookies.find((c) => c.name === CONSENT_COOKIE) ?? null;
};

test.describe("the consent banner", () => {
  test("appears on a first visit, with all six elements and nothing else", async ({ page }) => {
    await showBanner(page);

    const banner = region(page);
    await expect(banner.getByRole("heading", { name: "Cookies" })).toBeVisible();
    await expect(banner.getByText("decline to turn Clarity off")).toBeVisible();
    await expect(bannerButton(page, "Accept analytics")).toBeVisible();
    await expect(bannerButton(page, "Decline")).toBeVisible();
    await expect(bannerButton(page, "Choose what to share")).toBeVisible();
    await expect(banner.getByRole("link", { name: "How we use cookies" })).toBeVisible();

    // No dismiss control: a ✕ would be a second, vaguer decline, which is trick wording. Development
    // has one (the dev gate reopens the banner on every reload) behind NODE_ENV, which the bundler
    // inlines; this suite runs a production build, so it proves that branch is stripped.
    await expect(banner.getByRole("button", { name: /close|dismiss|✕|×/i })).toHaveCount(0);
  });

  test("Accept and Decline carry identical visual weight", async ({ page }) => {
    await showBanner(page);

    // The hardest constraint, and the likeliest broken by a "make Accept stand out" tweak. The two
    // decisions only: "Choose what to share" answers nothing and has its own test below.
    const metrics = await page.evaluate(() => {
      const labels = ["Accept analytics", "Decline"];
      return labels.map((label) => {
        const el = [...document.querySelectorAll("button")].find(
          (b) => b.textContent?.trim() === label,
        )!;
        const r = el.getBoundingClientRect();
        const c = getComputedStyle(el);
        return {
          label,
          height: Math.round(r.height),
          // `flex: 1 1 0` shares the row: sized by its words, Accept would take twice the target,
          // the same dark pattern through the layout.
          width: Math.round(r.width),
          fontSize: c.fontSize,
          fontWeight: c.fontWeight,
          background: c.backgroundColor,
          borderColor: c.borderTopColor,
          color: c.color,
          opacity: c.opacity,
          padding: c.padding,
        };
      });
    });

    const [accept, decline] = metrics;
    // Every property that could be used to de-emphasise a refusal.
    for (const key of [
      "height",
      "width",
      "fontSize",
      "fontWeight",
      "background",
      "borderColor",
      "color",
      "opacity",
      "padding",
    ] as const) {
      expect(decline![key], `Decline differs from Accept on ${key}`).toBe(accept![key]);
    }
  });

  test("both decisions are filled, and neither is an outline", async ({ page }) => {
    await showBanner(page);

    // The equal-weight test passes with BOTH outlined, and an outlined pair beside a filled
    // "Choose what to share" would promote the longer path over refusing.
    for (const label of ["Accept analytics", "Decline"]) {
      const filled = await bannerButton(page, label).evaluate((el) => {
        const c = getComputedStyle(el);
        return {
          transparent: c.backgroundColor === "rgba(0, 0, 0, 0)",
          borderWidth: c.borderTopWidth,
        };
      });
      expect(filled.transparent, `${label} has no fill`).toBe(false);
      expect(filled.borderWidth, `${label} has a border`).toBe("0px");
    }
  });

  test("Choose what to share is quieter than the decisions but still reachable", async ({
    page,
  }) => {
    await showBanner(page);

    // Quieter, as it answers nothing, but "de-emphasised" must not become "hard to find or hit".
    const customise = await bannerButton(page, "Choose what to share").evaluate((el) => {
      const c = getComputedStyle(el);
      return {
        height: Math.round(el.getBoundingClientRect().height),
        fontSize: c.fontSize,
        opacity: c.opacity,
      };
    });
    const accept = await bannerButton(page, "Accept analytics").evaluate((el) => ({
      fontSize: getComputedStyle(el).fontSize,
    }));

    // WCAG 2.2 · 2.5.8.
    expect(customise.height).toBeGreaterThanOrEqual(44);
    // The difference is fill and ink, never scale or opacity: that would be interface interference.
    expect(customise.fontSize).toBe(accept.fontSize);
    expect(customise.opacity).toBe("1");
  });

  test("sits on the start edge of the viewport", async ({ page }) => {
    await showBanner(page);

    // Against the viewport's midpoint, as the card's width differs per project; the START edge,
    // since it is `inset-inline-start`.
    const placement = await region(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { start: r.left, end: r.right, viewport: window.innerWidth };
    });
    expect(placement.start).toBeLessThan(placement.viewport / 2);
  });

  // A 560px card, not a bar across the foot (Shivanshu, 2026-12-14, undoing
  // the bar of 2026-12-12): the heading, the sentence and the link stacked.
  test("from lg, is a 560px card with its link under the sentence", async ({ page, isMobile }) => {
    test.skip(isMobile, "the card's width is the desktop's layout");
    await page.setViewportSize({ width: 1440, height: 900 });
    await showBanner(page);
    const box = (await region(page).boundingBox())!;
    expect(Math.round(box.x)).toBe(24);
    expect(Math.round(box.width)).toBe(560);
    const heading = (await region(page).getByRole("heading").boundingBox())!;
    const link = (await region(page).getByRole("link").first().boundingBox())!;
    expect(link.y).toBeGreaterThan(heading.y + heading.height);
    expect(Math.round(link.x)).toBe(Math.round(heading.x));
  });

  test("from md, puts its three choices on one row, the decisions the same width", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the row of three");
    await page.goto("/");
    for (const width of [768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const [accept, decline, choose] = await choices(page);
      expect([decline!.top, choose!.top], `${width}`).toEqual([accept!.top, accept!.top]);
      expect(decline!.width, `${width}`).toBe(accept!.width);
    }
  });

  // Shivanshu, 2026-12-21, from his phone: "Accept analytics" on one line with
  // Decline beside it, and the way to choose under the two.
  for (const path of ["/", "/ar"])
    test(`on a phone, puts the two decisions on the first row, each on one line: ${path}`, async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, "the phone's rows");
      await page.goto(path);
      for (const width of [320, 360, 390, 402, 440]) {
        await page.setViewportSize({ width, height: 844 });
        const [accept, decline, choose] = await choices(page);
        const at = `${width}px`;
        expect(decline!.top, at).toBe(accept!.top);
        // Neither answer is the larger, whatever its words' length.
        expect([decline!.width, decline!.height], at).toEqual([accept!.width, accept!.height]);
        // The third fills the row under them, at a finger's size.
        expect(choose!.top, at).toBe(accept!.bottom);
        expect(choose!.width, at).toBe(accept!.width + decline!.width + 8);
        for (const button of [accept!, decline!, choose!]) {
          expect(button.lines, at).toBe(1);
          expect(button.spare, at).toBeGreaterThanOrEqual(0);
          expect(button.height, at).toBeGreaterThanOrEqual(44);
        }
        await expectNoHorizontalOverflow(page);
      }
    });

  test("is not a modal: the page stays reachable behind it", async ({ page }) => {
    await showBanner(page, "/terms");

    // No scrim: a dimmed page withholds content pending a choice, a cookie wall.
    const scrims = await page.evaluate(() => {
      return [...document.querySelectorAll("div, section")].filter((el) => {
        const c = getComputedStyle(el);
        if (c.position !== "fixed") return false;
        const r = el.getBoundingClientRect();
        const coversViewport = r.width >= window.innerWidth && r.height >= window.innerHeight;
        const tinted = c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== "";
        return coversViewport && tinted && !el.closest('[aria-label="Cookie preferences"]');
      }).length;
    });
    expect(scrims).toBe(0);

    // The page still scrolls with the banner up.
    const before = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollBy(0, 400));
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before);

    // And the content underneath is still operable.
    await expect(page.locator("main")).toBeVisible();
  });

  test("comes last in the document, after the page content", async ({ page }) => {
    await showBanner(page);

    // Last in <body>, so a keyboard visitor reaches the page first. As DOCUMENT ORDER, not Tab:
    // Safari leaves links out of the Tab sequence, so an earlier Tab-based check measured only
    // Chromium.
    const isLast = await page.evaluate(() => {
      const banner = document.querySelector('[aria-label="Cookie preferences"]');
      const main = document.querySelector("main");
      const footer = document.querySelector("footer");
      if (!banner || !main || !footer) return null;
      // Node.DOCUMENT_POSITION_FOLLOWING === 4: the argument comes after `this`.
      const afterMain = (main.compareDocumentPosition(banner) & 4) !== 0;
      const afterFooter = (footer.compareDocumentPosition(banner) & 4) !== 0;
      return { afterMain, afterFooter };
    });
    expect(isLast).toEqual({ afterMain: true, afterFooter: true });
  });

  test("every control in it is reachable by keyboard", async ({ page }) => {
    await showBanner(page);

    // Whatever an engine's Tab order, each choice can be taken without a pointer: real <button>s,
    // which is why the brief rules out styled <div>s.
    for (const label of ["Accept analytics", "Decline", "Choose what to share"]) {
      const button = bannerButton(page, label);
      await button.focus();
      await expect(button).toBeFocused();
    }
  });
});

test.describe("the choice", () => {
  test("Accept stores consent and dismisses the banner", async ({ page }) => {
    await showBanner(page);
    await bannerButton(page, "Accept analytics").click();

    await expect(region(page)).toBeHidden();

    const cookie = await readCookie(page);
    expect(cookie).not.toBeNull();
    const record = JSON.parse(decodeURIComponent(cookie!.value));
    expect(record.analytics).toBe(true);
    expect(record.basis).toBe("explicit");
    // The record must carry the notice version and when the choice was made:
    // Legal §6 asks for "what was consented to, when, which notice version".
    expect(typeof record.version).toBe("string");
    expect(Number.isNaN(Date.parse(record.timestamp))).toBe(false);
    // And no identifier of any kind.
    expect(Object.keys(record).sort()).toEqual(["analytics", "basis", "timestamp", "version"]);
  });

  test("Decline stores a refusal and never re-prompts", async ({ page }) => {
    await showBanner(page);
    await bannerButton(page, "Decline").click();
    await expect(region(page)).toBeHidden();

    const record = JSON.parse(decodeURIComponent((await readCookie(page))!.value));
    expect(record.analytics).toBe(false);
    expect(record.basis).toBe("explicit");

    // Nagging is prohibited: no re-prompt on the next page or a later visit in the 12 months,
    // which catches a well-meaning "ask again just once".
    await page.goto("/terms");
    await page.waitForTimeout(600);
    await expect(region(page)).toHaveCount(0);

    await page.goto("/");
    await page.waitForTimeout(600);
    await expect(region(page)).toHaveCount(0);
  });

  test("the cookie is a 12-month, first-party, SameSite=Lax record", async ({ page }) => {
    await showBanner(page);
    await bannerButton(page, "Decline").click();
    await expect(region(page)).toBeHidden();

    const cookie = (await readCookie(page))!;
    expect(cookie.sameSite).toBe("Lax");
    expect(cookie.path).toBe("/");
    // Never httpOnly: the client script has to read it.
    expect(cookie.httpOnly).toBe(false);
    // 12 months, within a day's tolerance for clock skew in the run.
    const days = (cookie.expires * 1000 - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(360);
    expect(days).toBeLessThan(370);
  });

  test("an Escape pressed the instant the banner shows is not lost", async ({ page }) => {
    // A passive effect, after paint, once listened for Escape, so a quick press was lost (CI's
    // iPhone, intermittently). A MutationObserver presses it in the microtask after the banner's
    // wait comes off, before any paint: a layout effect hears it, a passive one never does.
    // Before that moment Escape does nothing (consent-arrival.spec.ts).
    await page.addInitScript(() => {
      new MutationObserver((records, watch) => {
        const shown = records.some(
          ({ target }) =>
            target instanceof Element &&
            target.matches("[data-consent-banner]:not([data-waiting])"),
        );
        if (!shown) return;
        watch.disconnect();
        (window as unknown as { __bannerSeen?: boolean }).__bannerSeen = true;
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      }).observe(document, { subtree: true, attributeFilter: ["data-waiting"] });
    });
    await page.goto("/");
    // It did show, so "gone" below means dismissed. Not networkidle: one slow image held that open
    // on CI and timed this out without testing anything.
    await expect
      .poll(
        () => page.evaluate(() => (window as unknown as { __bannerSeen?: boolean }).__bannerSeen),
        { timeout: 15_000 },
      )
      .toBe(true);
    await expect(region(page)).toHaveCount(0);
    expect(await readCookie(page)).toBeNull();
  });

  test("Escape dismisses without storing anything", async ({ page }) => {
    await showBanner(page);

    await page.keyboard.press("Escape");
    await expect(region(page)).toBeHidden();

    // Dismissal is not a decline: nothing is recorded, so no silent "no" is kept on file.
    expect(await readCookie(page)).toBeNull();

    // And it does come back, after the same wait as the first time.
    await showBanner(page);
  });

  // The open phone menu hides the banner, so an Escape there is the menu's.
  // Both orders: whichever came first is the one that hears the key first.
  for (const first of ["banner", "menu"] as const)
    test(`Escape in the phone menu leaves the banner, the ${first} having come first`, async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, "the phone menu is below lg");
      await page.goto("/contact");
      await expectHydrated(page);
      if (first === "banner") await waitForBanner(page);
      await page.getByRole("button", { name: "Open menu" }).click();
      const banner = page.locator("[data-consent-banner]");
      await expect(page.locator("[data-consent-banner]:not([inert])")).toHaveCount(1, {
        timeout: 15_000,
      });
      await expect(banner).toBeHidden();

      await page.keyboard.press("Escape");
      await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
      await expect(banner).toBeVisible();
      expect(await readCookie(page)).toBeNull();
    });
});

test.describe("the preferences panel", () => {
  test("replaces the banner rather than expanding beneath it", async ({ page }) => {
    await showBanner(page);

    const customise = bannerButton(page, "Choose what to share");
    await expect(customise).toHaveAttribute("aria-expanded", "false");
    await customise.click();

    // A second STAGE, not a drawer: the banner's heading and decisions leave the DOM, not merely
    // hidden as the old expansion was, which needed `inert` to keep it out of the tab order.
    await expect(region(page).getByRole("heading", { name: "Cookies", exact: true })).toHaveCount(
      0,
    );
    await expect(customise).toHaveCount(0);
    await expect(bannerButton(page, "Decline")).toHaveCount(0);

    // And the panel is the only thing in the region now.
    await expect(region(page).getByRole("heading", { name: "Cookie preferences" })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Analytics" })).toBeVisible();

    // Opening the panel is not a decision.
    expect(await readCookie(page)).toBeNull();
  });

  test("the panel overlaps the banner's own footprint", async ({ page }) => {
    await showBanner(page);

    // Both stages share their anchored edges, so the card never jumps to another corner.
    const before = await region(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { start: Math.round(r.left), bottom: Math.round(r.bottom) };
    });

    await bannerButton(page, "Choose what to share").click();
    await expect(page.getByRole("switch", { name: "Analytics" })).toBeVisible();

    const after = await region(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { start: Math.round(r.left), bottom: Math.round(r.bottom) };
    });

    // 1px of tolerance for subpixel layout, not for a repositioned card.
    expect(Math.abs(after.start - before.start)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.bottom - before.bottom)).toBeLessThanOrEqual(1);
  });

  test("Back returns to the banner without storing a choice", async ({ page }) => {
    await showBanner(page);

    // The banner's toggle is unmounted while the panel is open: without Back, a pointer user could
    // leave only by deciding, a cookie wall in miniature.
    await bannerButton(page, "Choose what to share").click();
    await expect(page.getByRole("switch", { name: "Analytics" })).toBeVisible();

    await region(page).getByRole("button", { name: "Back", exact: true }).click();

    await expect(bannerButton(page, "Accept analytics")).toBeVisible();
    await expect(bannerButton(page, "Decline")).toBeVisible();
    // Looking is not deciding, in either direction.
    expect(await readCookie(page)).toBeNull();
  });

  test("focus follows the stage change", async ({ page, browserName }) => {
    // WebKit's Tab sequence omits links but `focus()` and programmatic focus
    // work the same everywhere, so this holds in every engine.
    await showBanner(page);

    await bannerButton(page, "Choose what to share").click();
    // The focused control was just unmounted: without the handoff, focus falls back to <body>.
    const landedInPanel = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active || active === document.body) return false;
      return active.closest('[aria-label="Cookie preferences"]') !== null;
    });
    expect(landedInPanel, `focus left the panel on ${browserName}`).toBe(true);

    // And back again, onto the control that opened it.
    await region(page).getByRole("button", { name: "Back", exact: true }).click();
    await expect(bannerButton(page, "Choose what to share")).toBeFocused();
  });

  test("keeps the Clarity disclosure above the fold on open", async ({ page }) => {
    await showBanner(page);
    await bannerButton(page, "Choose what to share").click();
    await expect(page.getByRole("switch", { name: "Analytics" })).toBeVisible();

    // The hardest CONTENT constraint, why Analytics comes first and there is no Accept here. The
    // copy scrolls on a phone, where "visible" includes below the fold: the masking promise must
    // start inside the rows' box WITHOUT scrolling.
    const visible = await page.evaluate(() => {
      const region = document.querySelector('[aria-label="Cookie preferences"]')!;
      const rows = region.querySelector('[class*="rows"]')!;
      const disclosure = region.querySelector('[class*="disclosure"]')!;
      const rr = rows.getBoundingClientRect();
      const dr = disclosure.getBoundingClientRect();
      // Its first line at least, enough to read and to signal there is more.
      return dr.top >= rr.top - 1 && dr.top < rr.bottom - 16;
    });
    expect(visible, "the Clarity disclosure starts below the scroll fold").toBe(true);
  });

  test("the panel offers Save and a way back, and no Accept shortcut", async ({ page }) => {
    await showBanner(page);
    await bannerButton(page, "Choose what to share").click();

    const panel = region(page);
    await expect(panel.getByRole("button", { name: "Save preferences" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Back", exact: true })).toBeVisible();
    // Removed: Save with the switch on does the same, and a third button pushed the Clarity
    // disclosure below the fold. Accept is once, on the banner, one of two equal answers.
    await expect(panel.getByRole("button", { name: "Accept analytics" })).toHaveCount(0);
  });

  test("Essential reads as information, not a choice", async ({ page }) => {
    await page.goto("/cookie-preferences");

    const essential = page.getByRole("switch", { name: "Essential" });
    await expect(essential).toBeChecked();
    // Disabled: a switch that looks operable and silently refuses is a dark pattern.
    await expect(essential).toBeDisabled();
    await expect(page.getByText("Always on")).toBeVisible();
  });

  test("Analytics defaults off and saving it off is honoured", async ({ page }) => {
    await page.goto("/cookie-preferences");

    const analytics = page.getByRole("switch", { name: "Analytics" });
    await expect(analytics).not.toBeChecked();
    await expect(analytics).toBeEnabled();

    await page.getByRole("button", { name: "Save preferences" }).click();
    const record = JSON.parse(decodeURIComponent((await readCookie(page))!.value));
    expect(record.analytics).toBe(false);
  });

  test("the analytics switch is keyboard operable", async ({ page }) => {
    await page.goto("/cookie-preferences");

    const analytics = page.getByRole("switch", { name: "Analytics" });
    await analytics.focus();
    await expect(analytics).toBeFocused();
    await page.keyboard.press("Space");
    await expect(analytics).toBeChecked();

    await page.getByRole("button", { name: "Save preferences" }).click();
    const record = JSON.parse(decodeURIComponent((await readCookie(page))!.value));
    expect(record.analytics).toBe(true);
  });

  test("a switch turned on before the page's JavaScript arrives stays on, and saves", async ({
    page,
  }) => {
    // Found on CI's slow WebKit: the browser flipped the server-rendered switch, and React set it
    // back to off when it arrived. Holding the scripts makes it deterministic.
    await page.route("**/_next/static/chunks/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      await route.continue();
    });
    await page.goto("/cookie-preferences", { waitUntil: "commit" });
    const analytics = page.getByRole("switch", { name: "Analytics" });
    await analytics.waitFor({ state: "attached" });
    await analytics.focus();
    await page.keyboard.press("Space");
    expect(await analytics.isChecked()).toBe(true);

    await page.waitForLoadState("load");
    // Well past hydration, the choice is still the visitor's.
    await expect(page.getByRole("button", { name: "Save preferences" })).toBeEnabled();
    await expect(analytics).toBeChecked();
    await page.getByRole("button", { name: "Save preferences" }).click();
    const record = JSON.parse(decodeURIComponent((await readCookie(page))!.value));
    expect(record.analytics).toBe(true);
  });

  test("keeps the Clarity session-recording disclosure visible and separate", async ({ page }) => {
    await page.goto("/cookie-preferences");

    // The paragraph a careful reader would object to finding undisclosed: its own visible block.
    const disclosure = page.getByText(
      "Clarity records how a page is used, including clicks and scrolling.",
    );
    await expect(disclosure).toBeVisible();
    await expect(
      page.getByText("Anything typed into a form is masked and never recorded."),
    ).toBeVisible();
    // And the retention line stays its own paragraph rather than being folded in.
    await expect(page.getByText("Stored for up to 14 months.")).toBeVisible();
  });
});

test.describe("/cookie-preferences", () => {
  test("responds 200 with one h1", async ({ page }) => {
    const response = await page.goto("/cookie-preferences");
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(
      page.getByRole("heading", { level: 1, name: "Cookie preferences" }),
    ).toBeAttached();
  });

  test("passes axe accessibility checks", async ({ page }) => {
    await page.goto("/cookie-preferences");
    await expectAccessible(page);
  });

  test("the footer link opens the panel in place once a choice is on file", async ({
    page,
    browserName,
  }) => {
    // Withdrawal as easy as consent (Legal §6): once a choice exists, this link is the only way back.
    await showBanner(page, "/terms");
    await bannerButton(page, "Decline").click();
    await expect(region(page)).toHaveCount(0);

    const link = page.locator("footer").getByRole("link", { name: "Cookies", exact: true });
    await expect(link).toBeVisible();
    // A real link: the no-JS path and a modified click's target (the no-JS test below).
    await expect(link).toHaveAttribute("href", "/cookie-preferences");

    // A plain click opens the panel here rather than leaving the page.
    await link.click();
    await expect(page).toHaveURL(/\/terms$/);
    await expect(region(page)).toBeVisible();
    await expect(region(page).getByRole("button", { name: "Save preferences" })).toBeVisible();
    await expect(region(page).getByRole("button", { name: "Back" })).toBeVisible();

    // Escape closes it without deciding, focus back on the link: there is no banner to return to.
    await page.keyboard.press("Escape");
    await expect(region(page)).toHaveCount(0);
    // Same WebKit caveat as "focus follows the stage change": Safari does not
    // put links in the focus sequence, so the assertion is Chromium-only.
    if (browserName !== "webkit") await expect(link).toBeFocused();
  });

  test("without JavaScript the footer link is a plain link to the page", async ({ browser }) => {
    // The panel in place is an enhancement; the route is the guarantee.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/terms");
    await page.locator("footer").getByRole("link", { name: "Cookies", exact: true }).click();
    await expect(page).toHaveURL(/\/cookie-preferences$/);
    await expect(page.getByRole("heading", { level: 1, name: "Cookie preferences" })).toBeVisible();
    await context.close();
  });

  test("stays noindex while the copy is counsel-pending", async ({ page }) => {
    await page.goto("/cookie-preferences");
    // As /privacy and /terms: reviewed with the privacy policy, so indexing it first would publish
    // copy a lawyer has not seen.
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("no em dashes in the visible copy", async ({ page }) => {
    await page.goto("/cookie-preferences");
    // textContent, not innerText: the copy is checked even where a container is clipped.
    await expectNoEmDash(page.locator("main"));
  });

  test("does not overflow horizontally", async ({ page }) => {
    await page.goto("/cookie-preferences");
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("what the banner must not do", () => {
  test("loads no analytics script while the ids are unset, accepted or not", async ({ page }) => {
    // The ids are the switches, and this build has none: a script here means something else can
    // start one. What each choice does once they are set: src/lib/__tests__/clarity.test.ts, ga4.
    const thirdParty: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (/googletagmanager|google-analytics|clarity\.ms|analytics\.google/.test(url)) {
        thirdParty.push(url);
      }
    });

    await showBanner(page);
    await bannerButton(page, "Accept analytics").click();
    await expect(region(page)).toBeHidden();
    await page.goto("/terms");
    await page.waitForTimeout(800);

    expect(thirdParty).toEqual([]);
  });

  test("the privacy policy no longer claims there is no banner", async ({ page }) => {
    await page.goto("/privacy");
    const copy = (await page.locator("main").textContent()) ?? "";
    // It once said so in bold: with the banner shipped, a misrepresentation, and the deck holds an
    // inaccurate policy worse than none.
    expect(copy).not.toContain("there is no cookie consent banner");
    // And the anchor the banner links to has to exist.
    await expect(page.locator("#cookies")).toHaveCount(1);
  });
});
