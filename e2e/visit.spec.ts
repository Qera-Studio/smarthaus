import { ui } from "../src/content/ui";
import { longDate, visitMonths } from "../src/lib/visit-dates";
import { expect, test, type Page } from "./fixtures";
import {
  bannerHere,
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  withConsentDecided,
} from "./checks";
import { line, mailFor, sentMail, uniqueName } from "./mail";

/**
 * The site-visit page (checklist 40): four steps on one card, sent as one
 * email. What each step asks and refuses is unit tested
 * (src/app/[lang]/visit/__tests__); this is what only a browser can say: that
 * a visit can be asked for on every device, by keyboard, without JavaScript
 * and over a connection that drops, and that nothing is in the way of it.
 */

/** The first two days there are to ask for, and the Sunday nearest. */
const MONTHS = visitMonths(new Date()).map(({ days }) => days.filter(({ open }) => open));
const DAYS = MONTHS.flat();
const [FIRST, SECOND] = DAYS.map(({ iso }) => iso) as [string, string];

const card = (page: Page) => page.locator("main form");
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });
const next = (page: Page) => card(page).getByRole("button", { name: "Next", exact: true });
const submit = (page: Page) => card(page).getByRole("button", { name: "Book my site visit" });
/** A native radio under the tile drawn for it: the tile is what is pressed. */
const tile = (page: Page, name: string, value: string) =>
  card(page).locator(`label:has([name="${name}"][value="${value}"])`);

async function open(page: Page, path = "/visit") {
  await page.goto(path);
  await expectHydrated(page);
}
/**
 * The step Next opened has the focus on its heading. Should it not, the error
 * says what has it, and whether the page has the focus at all: WebKit on
 * Linux, in CI, once opened the property step from a press and left its
 * heading without it, which no run on a Mac has repeated (checklist 208).
 */
async function expectOpened(page: Page, name: string) {
  try {
    await expect(heading(page, name)).toBeFocused();
  } catch (error) {
    const held = await page.evaluate(
      () =>
        `${document.activeElement?.outerHTML.slice(0, 160)}, the page ${document.hasFocus() ? "with" : "without"} the focus`,
    );
    throw new Error(`${(error as Error).message}\nThe focus is on ${held}`, { cause: error });
  }
}
async function toAddress(page: Page, name = "Amal Haddad") {
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Phone").fill("0501234567");
  await next(page).click();
  await expectOpened(page, "Where is the property?");
}
/**
 * What is left of an address once its area is picked: all of it is asked for.
 * Filled without a key pressed, as a browser fills it, so nothing calls off the
 * move the area has set going: it must see the rest was empty when it was pressed.
 */
async function fillHome(page: Page) {
  await page.locator("#unit").fill("Villa 24");
  await page.locator("#street").fill("Golf Place");
}
async function toProperty(page: Page, name?: string) {
  await toAddress(page, name);
  await card(page).getByRole("button", { name: "Palm Jumeirah" }).click();
  await fillHome(page);
  await next(page).click();
  await expectOpened(page, "Tell us about the property");
}
async function toVisit(page: Page, name?: string) {
  await toProperty(page, name);
  await next(page).click();
  await expectOpened(page, "When should we come?");
}

/** The day the visitor asked for may be in the next month shown. */
async function pickDay(page: Page, iso: string) {
  const day = tile(page, "day", iso);
  if (!(await day.isVisible())) await page.getByRole("button", { name: "Next month" }).click();
  await day.click();
}

async function bookOne(page: Page) {
  // Five accessibility scans: 12s here on WebKit, and CI takes twice as long.
  test.setTimeout(90_000);
  const name = uniqueName("Visit");
  await open(page);
  const sound = async () => {
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page);
  };
  await sound();

  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Phone").pressSequentially("0501234567");
  await expect(page.getByLabel("Phone")).toHaveValue("050 123 4567");
  // Nothing goes on while a field is empty, the optional ones included.
  await page.waitForTimeout(450);
  await expect(heading(page, "First, how do we reach you?")).toBeVisible();
  await next(page).click();

  await expect(heading(page, "Where is the property?")).toBeInViewport();
  await sound();
  await card(page).getByRole("button", { name: "Palm Jumeirah" }).click();
  await expect(page.getByLabel("Community or area")).toHaveValue("Palm Jumeirah");
  await fillHome(page);
  await next(page).click();

  await expect(heading(page, "Tell us about the property")).toBeInViewport();
  await tile(page, "propertyType", "Villa").click();
  await card(page).getByRole("button", { name: "Renovation" }).click();
  await sound();
  await next(page).click();

  await expect(heading(page, "When should we come?")).toBeInViewport();
  await pickDay(page, FIRST);
  await tile(page, "time", "Morning").click();
  await sound();
  await submit(page).click();

  const done = page.getByRole("heading", { level: 2, name: /^Your site visit is pencilled in/ });
  await expect(done).toBeFocused();
  await expect(done).toBeInViewport();
  await expect(page.getByText(/^You asked for/)).toContainText("+971 50 123 4567");
  await sound();
  await expectNoEmDash(page.locator("main"));

  const mail = await sentMail(name);
  expect(mail.subject).toBe(`Site visit — ${name}`);
  expect(line(mail, "Day")).toContain(`(${FIRST})`);
  expect(line(mail, "Phone")).toBe("+971501234567");
  expect(line(mail, "Community")).toBe("Palm Jumeirah");
  expect(line(mail, "Home")).toBe("Villa 24");
  expect(line(mail, "Street")).toBe("Golf Place");
  expect(line(mail, "Stage")).toBe("Renovation");
}

test("a visit can be asked for from start to finish", async ({ page }) => {
  await bookOne(page);
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test(`and at ${width} by ${height}`, async ({ page }, info) => {
    test.skip(info.project.name !== "Desktop Chrome", "a size, not a device");
    await page.setViewportSize({ width, height });
    await bookOne(page);
  });
}

test("an email alone is enough to be answered on", async ({ page }) => {
  const name = uniqueName("By email");
  await open(page);
  await page.getByLabel("Name").fill(name);
  await page.locator("#email").fill("amal@example.com");
  await next(page).click();
  await card(page).getByRole("button", { name: "Palm Jumeirah" }).click();
  await fillHome(page);
  for (let i = 0; i < 2; i += 1) await next(page).click();
  await pickDay(page, FIRST);
  await submit(page).click();
  await expect(page.getByText(/^You asked for/)).toContainText(
    "We’ll email you at amal@example.com within 6 hours",
  );
  await expectNoHorizontalOverflow(page);
  const mail = await sentMail(name);
  expect(line(mail, "Phone")).toBe("not given");
  expect(line(mail, "Email")).toBe("amal@example.com");
});

test("by keyboard alone, with Enter to go on and the arrows to choose", async ({ page }, info) => {
  test.skip(info.project.name !== "Desktop Chrome", "a hardware keyboard");
  const name = uniqueName("Keys");
  const keys = page.keyboard;
  const on = (selector: string) => expect(page.locator(selector)).toBeFocused();
  await open(page);
  await page.getByLabel("Name").focus();
  await keys.type(name);
  await keys.press("Tab");
  await keys.press("Tab");
  await keys.type("0501234567");
  await keys.press("Enter");
  await expect(heading(page, "Where is the property?")).toBeFocused();

  // One stop for the emirates, at the one that is chosen.
  await keys.press("Tab");
  await on('[name="emirate"][value="Dubai"]');
  await keys.press("ArrowRight");
  await on('[name="emirate"][value="Abu Dhabi"]');
  await keys.press("ArrowRight");
  await on('[name="emirate"][value="Sharjah"]');
  await keys.press("Tab");
  await on("#community");
  await keys.type("Alj");
  await keys.press("Tab");
  await expect(page.getByRole("button", { name: "Aljada" })).toBeFocused();
  await keys.press("Enter");
  await on("#community");
  await expect(page.locator("#community")).toHaveValue("Aljada");
  await page.locator("#unit").focus();
  await keys.type("25");
  await keys.press("Tab");
  await on("#street");
  await keys.type("Tower 3");
  // Tab out of the last field is a way past it, not an answer to it.
  await keys.press("Tab");
  await page.waitForTimeout(400);
  await expect(heading(page, "Where is the property?")).toBeVisible();
  await page.locator("#street").focus();
  await keys.press("Enter");
  await expect(heading(page, "Tell us about the property")).toBeFocused();

  await keys.press("Tab");
  await keys.press("Space");
  await expect(page.locator('[name="propertyType"][value="Villa"]')).toBeChecked();
  const slider = page.getByRole("slider");
  await slider.focus();
  await keys.press("ArrowRight");
  await keys.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuetext", "Ready");
  // The arrows look the choices over, and nothing goes on under them.
  await page.locator('[name="automation"][value="Not sure yet"]').focus();
  await keys.press("ArrowLeft");
  await on('[name="automation"][value="Wireless"]');
  await page.waitForTimeout(400);
  await on('[name="automation"][value="Wireless"]');
  await next(page).focus();
  await keys.press("Space");
  await expect(heading(page, "When should we come?")).toBeFocused();

  // The arrows step over a Sunday and stay inside the month that shows.
  const first = page.locator(`[name="day"][value="${FIRST}"]`);
  if (!(await first.isVisible()))
    await page.getByRole("button", { name: "Next month" }).press("Enter");
  await first.focus();
  await keys.press("Space");
  await expect(first).toBeChecked();
  await submit(page).focus();
  await keys.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: /pencilled in/ })).toBeFocused();
  const mail = await sentMail(name);
  expect(line(mail, "Emirate")).toBe("Sharjah");
  expect(line(mail, "Community")).toBe("Aljada");
  expect(line(mail, "Street")).toBe("Tower 3");
  expect(line(mail, "Stage")).toBe("Ready");
  expect(line(mail, "System")).toBe("Wireless");
});

// Safari's Tab goes to the one picked radio of a group and to no other. With
// the three months in one group, every day but those of the month of the day
// picked was out of a keyboard's reach.
test("a day of another month can be reached by keyboard once one is picked", async ({ page }) => {
  const keys = page.keyboard;
  const held = () =>
    page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value ?? "");
  const [second, third] = MONTHS[1]!.map(({ iso }) => iso) as [string, string];
  await open(page);
  await toVisit(page);
  await pickDay(page, FIRST);
  await page.getByRole("button", { name: "Next month" }).press("Enter");
  await keys.press("Tab");
  expect(await held()).toBe(second);
  await keys.press("ArrowRight");
  expect(await held()).toBe(third);
  await expect(page.locator('input[name="date"]')).toHaveValue(third);
  // Back in the first month, the day picked there before is let go of.
  await page.getByRole("button", { name: "Previous month" }).press("Enter");
  await expect(card(page).getByRole("radiogroup", { name: "Preferred date" })).toBeVisible();
  await expect(tile(page, "day", FIRST).locator("input")).not.toBeChecked();
});

/** How much of the choice in hand can be seen, from none of it to all: 0 to 1. */
const inSight = (page: Page) =>
  page.evaluate(() => {
    const tile = document.activeElement!.closest("label")!;
    const { left, top, width, height } = tile.getBoundingClientRect();
    const at = [0.1, 0.3, 0.5, 0.7, 0.9];
    const seen = at.flatMap((x) =>
      at.map((y) => document.elementFromPoint(left + x * width, top + y * height)),
    );
    return seen.filter((el) => el?.closest("label") === tile).length / seen.length;
  });

// WCAG 2.4.11. Below lg the cookie banner lifts the chat launcher up over the
// card, and some of the days a keyboard came to were wholly under it.
test.describe("with the cookie banner up", () => {
  for (const path of ["/visit", "/ar/visit"]) {
    test(`every day a keyboard comes to can be seen at ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await open(page, path);
      await bannerHere(page);
      // The last step by its own button, whose words are the language's.
      const on = card(page).locator("[data-keep-clear] [type=submit]");
      await page.locator("#name").fill("Amal Haddad");
      await page.locator("#phone").fill("0501234567");
      await on.press("Enter");
      await page.locator("#community").fill("Al Barari");
      await fillHome(page);
      for (let i = 0; i < 2; i += 1) await on.press("Enter");
      const days = card(page).locator('[name="day"]:enabled');
      await days.first().focus();
      for (let i = (await days.count()) - 1; i >= 0; i -= 1) {
        await expect.poll(() => inSight(page)).toBe(1);
        await page.keyboard.press("ArrowRight");
      }
    });
  }

  // On a short screen the banner covers most of the card and stands aside for
  // the keyboard (checklist 190). WebKit does not call a radio its arrows have
  // just moved to :focus-visible, and the banner came back over the choice.
  // Its pointer-events, not its opacity, which fades and reads 0 at first.
  test("the banner stays aside at every choice the arrows come to", async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await open(page);
    await bannerHere(page);
    const banner = page.locator("[data-consent-banner]");
    const on = card(page).locator("[data-keep-clear] [type=submit]");
    await page.locator("#name").fill("Amal Haddad");
    await page.locator("#phone").fill("0501234567");
    await on.press("Enter");
    for (const name of ["emirate", "propertyType", "automation", "day"]) {
      if (name === "propertyType") {
        await page.locator("#community").fill("Al Barari");
        await fillHome(page);
      }
      if (name === "propertyType" || name === "day") await on.press("Enter");
      const group = card(page).locator(`[name="${name}"]:enabled`);
      await group.first().focus();
      for (let i = await group.count(); i > 1; i -= 1) {
        await page.keyboard.press("ArrowRight");
        await expect(banner, `${name}, ${i} from the end`).toHaveCSS("pointer-events", "none");
        await expect.poll(() => inSight(page), `${name}, ${i} from the end`).toBeGreaterThan(0);
      }
    }
    // And it is still there to be answered: its own buttons bring it back.
    await banner.getByRole("button").last().focus();
    await expect(banner).toHaveCSS("opacity", "1");
  });

  test("a tap on a choice leaves the page where it is", async ({ page, isMobile }) => {
    test.skip(!isMobile, "a finger");
    await open(page);
    await bannerHere(page);
    await page.getByLabel("Name").fill("Amal Haddad");
    await page.getByLabel("Phone").fill("0501234567");
    await next(page).press("Enter");
    // Off the first, so that it can be tapped.
    await page.locator('[name="emirate"][value="Dubai"]').press("ArrowRight");
    const first = tile(page, "emirate", "Dubai");
    // Once the step has slid in, since half way there it lies under the chat.
    // Beside the chat, below the line the page scrolls a focus up to.
    await first.evaluate(async (el) => {
      const slides = el.closest("form")!.getAnimations({ subtree: true });
      await Promise.allSettled(slides.map(({ finished }) => finished));
      const chat = document.querySelector("[data-chat] button")!.getBoundingClientRect();
      scrollBy(0, el.getBoundingClientRect().top - chat.top - 4);
    });
    const { x, y, width } = (await first.boundingBox())!;
    const before = await page.evaluate(() => window.scrollY);
    await page.touchscreen.tap(x + width / 2, y + 20);
    await expect(first.locator("input")).toBeChecked();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });
});

// Shivanshu, 2026-12-20: "increase the width of that line and made it wider".
test("the line over the button runs the card's full width", async ({ page }) => {
  for (const path of ["/visit", "/ar/visit"]) {
    await open(page, path);
    await page
      .locator("main form > [hidden]")
      .evaluateAll((steps) => steps.forEach((step) => step.removeAttribute("hidden")));
    const line = card(page).locator('p:has(a[href$="/privacy"])');
    const [own, whole] = await line.evaluate((el) => [
      el.getBoundingClientRect().width,
      el.closest("form")!.getBoundingClientRect().width,
    ]);
    expect(own).toBeGreaterThan(whole! - 1);
  }
});

/** WCAG 1.4.12's text spacing, the letters left joined in Arabic. */
const spacing = (arabic: boolean) => `* {
  line-height: 1.5 !important;
  word-spacing: 0.16em !important;
  ${arabic ? "" : "letter-spacing: 0.12em !important;"}
}`;

/** Every name drawn on a tile that runs out of it, and every two stages that touch. */
const collisions = (page: Page) =>
  page.locator("main form").evaluate((form) => {
    const words = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const rects: DOMRect[] = [];
      while (text.nextNode()) {
        range.selectNodeContents(text.currentNode);
        rects.push(...range.getClientRects());
      }
      return rects.filter(({ width }) => width > 1);
    };
    const out = [...form.querySelectorAll("label:has([type=radio])")].flatMap((label) => {
      const box = label.getBoundingClientRect();
      return words(label).some(({ left, right }) => left < box.left || right > box.right)
        ? [label.textContent!.trim()]
        : [];
    });
    const stops = [...form.querySelectorAll("button[aria-pressed]")];
    const met = stops.flatMap((stop, i) =>
      stops
        .slice(i + 1)
        .filter((other) =>
          words(stop).some((a) =>
            words(other).some(
              (b) =>
                a.left < b.right + 4 &&
                b.left < a.right + 4 &&
                a.top < b.bottom - 1 &&
                b.top < a.bottom - 1,
            ),
          ),
        )
        .map((other) => `${stop.textContent} / ${other.textContent}`),
    );
    return [...out, ...met];
  });

// 320px is a small phone, and a desktop page at 400% zoom (1.4.10).
for (const path of ["/visit", "/ar/visit"]) {
  for (const width of [320, 360, 402]) {
    test(`at ${width}px every choice keeps its name to itself at ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page, path);
      // Every step at once: the names are what is looked at, not the way there.
      await page
        .locator("main form > [hidden]")
        .evaluateAll((steps) => steps.forEach((step) => step.removeAttribute("hidden")));
      expect(await collisions(page)).toEqual([]);
      await expectNoHorizontalOverflow(page);
      await page.addStyleTag({ content: spacing(path.startsWith("/ar")) });
      expect(await collisions(page)).toEqual([]);
      await expectNoHorizontalOverflow(page);
    });
  }
}

test.describe("a connection that drops", () => {
  // The browser says so itself for the send that was cut off, each in its words.
  test.use({
    consoleAllow: [
      /Failed to load resource|due to access control checks|Web Inspector blocked .*\/visit/,
    ],
  });

  test("costs no answer, and the visit goes when it is sent again", async ({ page }) => {
    const name = uniqueName("Dropped");
    await open(page);
    await toVisit(page, name);
    await pickDay(page, SECOND);
    await tile(page, "time", "Evening").click();

    await page.route("**/visit", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await submit(page).click();
    await expect(card(page).getByRole("alert")).toContainText("That didn’t send.");
    await expect(page.locator(`[name="day"][value="${SECOND}"]`)).toBeChecked();
    await expect(page.locator('[name="time"][value="Evening"]')).toBeChecked();
    await expect(page.locator("#name")).toHaveValue(name);
    expect(await mailFor(name)).toEqual([]);

    await page.unroute("**/visit");
    await submit(page).click();
    await expect(page.getByRole("heading", { level: 2, name: /pencilled in/ })).toBeVisible();
    const mail = await sentMail(name);
    expect(line(mail, "Day")).toContain(`(${SECOND})`);
    expect(line(mail, "Time")).toMatch(/^Evening/);
  });
});

test("every choice is still made after going all the way back and on again", async ({ page }) => {
  await open(page);
  await toAddress(page);
  await tile(page, "emirate", "Ajman").click();
  await page.getByLabel("Community or area").fill("Al Zorah");
  await fillHome(page);
  await next(page).click();
  await tile(page, "propertyType", "Penthouse").click();
  await card(page).getByRole("button", { name: "Being built" }).click();
  // The last of the step's questions, and so the way on.
  await tile(page, "automation", "Wired").click();
  await expect(heading(page, "When should we come?")).toBeFocused();
  await pickDay(page, FIRST);
  const back = card(page).getByRole("button", { name: "Back", exact: true });
  for (let i = 0; i < 3; i += 1) await back.click();
  await expect(heading(page, "First, how do we reach you?")).toBeFocused();
  for (let i = 0; i < 3; i += 1) await next(page).click();
  for (const [name, value] of [
    ["emirate", "Ajman"],
    ["propertyType", "Penthouse"],
    ["automation", "Wired"],
    ["day", FIRST],
  ])
    await expect(page.locator(`[name="${name}"][value="${value}"]`)).toBeChecked();
  await expect(page.locator('[name="stage"]')).toHaveValue("Under construction");
});

test("the stage answers a press anywhere along its line, the first stop included", async ({
  page,
}) => {
  await open(page);
  await toProperty(page);
  const slider = page.getByRole("slider");
  await slider.scrollIntoViewIfNeeded();
  const { width, height } = (await slider.boundingBox())!;
  for (const [at, said] of [
    [0.02, "Being built"],
    [0.98, "Existing property"],
    [0.35, "Renovation"],
  ] as const) {
    await slider.click({ position: { x: width * at, y: height / 2 } });
    await expect(slider).toHaveAttribute("aria-valuetext", said);
  }
});

// Shivanshu, 2026-12-20: it starts and ends where the fields over it do.
for (const path of ["/visit", "/ar/visit"]) {
  for (const width of [320, 390, 1440]) {
    test(`the stage's line runs from edge to edge at ${width}px, its dot on each stop, at ${path}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, path);
      await page
        .locator("main form > [hidden]")
        .evaluateAll((steps) => steps.forEach((step) => step.removeAttribute("hidden")));
      const stops = card(page).locator("button[aria-pressed]");
      const measure = () =>
        page.getByRole("slider").evaluate((range) => {
          const box = (el: Element) => el.getBoundingClientRect();
          const rtl = document.documentElement.dir === "rtl";
          const tiles = [...document.querySelectorAll("label:has([name=automation])")].map(box);
          const start = rtl ? tiles[0]!.right : tiles[0]!.left;
          const end = rtl ? tiles.at(-1)!.left : tiles.at(-1)!.right;
          const line = box(range);
          const dot = box(range.nextElementSibling!);
          const marks = [...range.previousElementSibling!.children].map((stop) => {
            const mark = getComputedStyle(stop, "::before");
            return box(stop).left + parseFloat(mark.left) + 4;
          });
          // From the side the page reads from.
          const at = (x: number) => Math.abs(x - start);
          return {
            width: Math.abs(end - start),
            line: [rtl ? line.right : line.left, rtl ? line.left : line.right].map(at),
            dot: [rtl ? dot.right : dot.left, rtl ? dot.left : dot.right].map(at),
            marks: marks.map(at),
          };
        });
      for (let i = 0; i < 4; i += 1) {
        await stops.nth(i).click();
        await expect(stops.nth(i)).toHaveAttribute("aria-pressed", "true");
        // The dot glides there.
        await expect
          .poll(async () => {
            const { width: w, line, dot, marks } = await measure();
            const near = (a: number, b: number) => Math.abs(a - b) <= 1;
            const middle = (dot[0]! + dot[1]!) / 2;
            return {
              line: near(line[0]!, 0) && near(line[1]!, w),
              inside: dot[0]! >= -1 && dot[1]! <= w + 1,
              // The outer marks are at the line's own ends, under the dot.
              onMark: Math.abs(marks[i]! - middle) <= (i === 1 || i === 2 ? 1 : 7.5),
              flush: i === 0 ? near(dot[0]!, 0) : i === 3 ? near(dot[1]!, w) : true,
            };
          })
          .toEqual({ line: true, inside: true, onMark: true, flush: true });
      }
    });
  }
}

for (const [path, language] of [
  ["/visit", "en"],
  ["/ar/visit", "ar"],
] as const) {
  test(`the stages' names stand clear of each other at ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page, path);
    const t = ui(language).visit;
    await page.locator("#name").fill("Amal");
    await page.locator("#phone").fill("0501234567");
    await card(page).getByRole("button", { name: t.next }).click();
    await page.locator("#community").fill("Al Barari");
    await fillHome(page);
    await card(page).getByRole("button", { name: t.next }).click();
    await page.getByRole("slider").scrollIntoViewIfNeeded();
    // The words themselves, not their buttons, which share the row equally.
    const names = await card(page)
      .locator("button[aria-pressed]")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const range = document.createRange();
          range.selectNodeContents(button);
          const { left, right } = range.getBoundingClientRect();
          return { left, right };
        }),
      );
    expect(names).toHaveLength(4);
    names.sort((a, b) => a.left - b.left);
    for (let i = 1; i < names.length; i += 1)
      expect(names[i]!.left - names[i - 1]!.right).toBeGreaterThanOrEqual(4);
    await expectNoHorizontalOverflow(page);
  });
}

// The focus went to the heading of the step being left, and was lost with it, when
// Next came between a redraw and its effects. The redraw here is the error a beat
// after a bad number is left; Next is pressed in the microtask that follows it.
test("a step opened just as the form redraws still has the focus on its heading", async ({
  page,
}) => {
  await open(page);
  await page.getByLabel("Name").fill("Amal Haddad");
  await page.locator("#phone").evaluate((phone: HTMLInputElement) => {
    new MutationObserver((_, watch) => {
      if (phone.ariaInvalid !== "true") return;
      watch.disconnect();
      phone.value = "0501234567";
      [...phone.form!.querySelectorAll("button")]
        .find((el) => el.checkVisibility() && el.textContent === "Next")!
        .click();
    }).observe(phone, { attributes: true });
  });
  await page.locator("#phone").fill("123");
  await page.locator("#phone").blur();
  await expectOpened(page, "Where is the property?");
});

for (const banner of [true, false])
  test(`nothing floats over the button that goes on, the cookie banner ${banner ? "up" : "answered"}`, async ({
    page,
  }) => {
    if (!banner) await withConsentDecided(page);
    await open(page);
    await toProperty(page);
    await expect(page.locator("[data-consent-banner]")).toBeVisible({ visible: banner });
    const launcher = page.locator("[data-chat] button").first();
    const scrollTo = (top: number) =>
      page.evaluate((to) => window.scrollTo({ top: to, behavior: "instant" }), top);
    // The button exactly where the launcher floats, wherever that is here.
    const { y } = (await launcher.boundingBox())!;
    const at = await next(page).evaluate((el) => el.getBoundingClientRect().top + scrollY);
    await scrollTo(at - y);
    await expect(launcher).toBeHidden();
    // Nor does the way back to the top, which on a phone has the same corner.
    const ends = await next(page).evaluate((el) => {
      const { right, top, height } = el.getBoundingClientRect();
      const step = [0.2, 0.5, 0.8].map((part) => top + part * height);
      return step.every((y) => el.contains(document.elementFromPoint(right - 2, y)));
    });
    expect(ends).toBe(true);
    if (page.viewportSize()!.width < 1024)
      await expect(page.getByRole("button", { name: "Back to top" })).toHaveCount(0);
    // So a press there is the form's.
    await next(page).click();
    await expect(heading(page, "When should we come?")).toBeFocused();
    // And it is back once the button is out of its way.
    await scrollTo(100_000);
    await expect(launcher).toBeVisible();
  });

test("the answers are beside the card on a wide screen, and a closed row on a narrow one", async ({
  page,
}) => {
  await open(page);
  const answers = page.getByRole("region", { name: "Your details so far" });
  const wide = page.viewportSize()!.width >= 1024;
  await page.getByLabel("Name").fill("Amal");
  if (!wide) {
    // Not on the first step: it would push the field being typed in down.
    await expect(answers).toBeHidden();
    await page.getByLabel("Phone").fill("0501234567");
    await next(page).click();
    await expect(answers.getByText("Amal").locator("visible=true")).toHaveCount(0);
    await answers.getByText("Your details (3)").click();
  }
  await expect(answers.getByText("Amal").locator("visible=true")).toHaveCount(1);
  if (wide) {
    // Written as an address is, its second line under its first.
    await page.locator("#email").fill("amal@example.com");
    await next(page).click();
    await page.getByLabel("Community or area").fill("DAMAC Hills");
    await page.getByLabel("Home number").fill("25");
    await page.getByLabel("Street or building").fill("Golf Place");
    const address = answers.getByText(/DAMAC Hills/).locator("visible=true");
    expect(await address.innerText()).toBe("25, Golf Place,\nDAMAC Hills, Dubai");
    const lines = await address.evaluate((el) =>
      [...el.getClientRects()].filter(({ width }) => width > 1).map(({ top }) => Math.round(top)),
    );
    expect(new Set(lines).size).toBe(2);
    await expect(answers.getByText(/^0\d/)).toHaveCount(0);
    return;
  }
  await answers.getByRole("button", { name: "Edit About you" }).click();
  await expect(heading(page, "First, how do we reach you?")).toBeFocused();
  await card(page).getByRole("button", { name: "Save" }).click();
  await expect(heading(page, "Where is the property?")).toBeFocused();
});

/**
 * Shivanshu, 2026-12-20: a step whose every field is filled in opens the next
 * one by itself. What may and may not set it off is unit tested; this is the part
 * that is each browser's own: where it puts the focus when something is
 * pressed, and what a finger meets when the card changes under it.
 */
test.describe("moving on by itself", () => {
  const beat = (page: Page) => page.waitForTimeout(450);
  const ADDRESS = "Where is the property?";
  const PROPERTY = "Tell us about the property";
  async function fillAddress(page: Page) {
    await page.locator("#community").fill("DAMAC Hills");
    await page.locator("#unit").fill("25");
    await page.locator("#street").pressSequentially("Golf Place");
    await expect(page.locator("#street")).toBeFocused();
  }

  /** Everything the first step asks for, the phone number last. */
  async function fillAbout(page: Page) {
    await page.locator("#name").fill("Amal");
    await page.locator("#organisation").fill("Haddad Interiors");
    await page.locator("#email").fill("amal@example.com");
    await page.locator("#phone").pressSequentially("0501234567");
  }

  test("is said on one line, between the first heading and its fields", async ({ page }) => {
    for (const [path, language] of [
      ["/visit", "en"],
      ["/ar/visit", "ar"],
    ] as const) {
      await page.goto(path);
      const advice = page.getByText(ui(language).visit.opensNext);
      const { y, height } = (await advice.boundingBox())!;
      const size = await advice.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
      expect(height).toBeLessThan(size * 1.5);
      const title = (await card(page).getByRole("heading", { level: 2 }).boundingBox())!;
      expect(y).toBeGreaterThanOrEqual(title.y + title.height);
      expect(y + height).toBeLessThan((await page.locator("#name").boundingBox())!.y);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("from the last digit, once every other field is filled in", async ({ page }) => {
    await open(page);
    await fillAbout(page);
    await expect(heading(page, ADDRESS)).toBeFocused();
  });

  test("a field left for empty space is finished, and one left for a control is not", async ({
    page,
  }) => {
    await open(page);
    await toAddress(page);
    await fillAddress(page);
    // Safari gives a pressed button no focus, so the field is left for nothing
    // there as well: this is the press that tells the two apart.
    await card(page).getByText("Home number").click();
    await beat(page);
    await expect(heading(page, ADDRESS)).toBeVisible();
    await page.locator("#street").focus();
    await card(page).getByRole("button", { name: "Back", exact: true }).click();
    await beat(page);
    await expect(heading(page, "First, how do we reach you?")).toBeFocused();
    await next(page).click();
    await expect(heading(page, ADDRESS)).toBeFocused();

    // Come back to and not touched: it stays put, whatever is pressed.
    await page.locator("#street").focus();
    await heading(page, ADDRESS).click();
    await beat(page);
    await expect(heading(page, ADDRESS)).toBeVisible();
    await page.locator("#street").fill("Golf Vista");
    await heading(page, ADDRESS).click();
    await expect(heading(page, PROPERTY)).toBeFocused();
  });

  // The button is where it was, and the step under it is not.
  test("a press already on its way to Next lands on nothing", async ({ page }) => {
    await open(page);
    await toProperty(page);
    await tile(page, "propertyType", "Villa").click();
    await card(page).getByRole("button", { name: "Renovation" }).click();
    await tile(page, "automation", "Wireless").click();
    await expect(heading(page, "When should we come?")).toBeVisible();
    await submit(page).dispatchEvent("click");
    await expect(page.locator("#date-error")).toHaveCount(0);
    await expect(submit(page)).toBeEnabled();
    await page.waitForTimeout(700);
    await submit(page).click();
    await expect(page.locator("#date-error")).toHaveText(/^Pick a day/);
  });

  test("goes back to the step the visitor was on, from an answer changed on the way", async ({
    page,
  }) => {
    await open(page);
    await toProperty(page);
    const answers = page.getByRole("region", { name: "Your details so far" });
    const row = answers.getByText(/^Your details \(/);
    if (await row.isVisible()) await row.click();
    await answers.getByRole("button", { name: "Edit Address" }).click();
    await expect(heading(page, ADDRESS)).toBeFocused();
    await page.locator("#street").fill("Sumac Street");
    await heading(page, ADDRESS).click();
    await expect(heading(page, PROPERTY)).toBeFocused();
    await expect(answers.getByText(/Sumac Street/).first()).toBeAttached();
  });
});

// Shivanshu, 2026-12-20: much smaller, with an asterisk, and 8px under its field.
for (const path of ["/visit", "/ar/visit", "/contact", "/ar/contact"])
  test(`a warning is small, marked, and reads as its words alone at ${path}`, async ({ page }) => {
    await open(page, path);
    const t = ui(path.startsWith("/ar") ? "ar" : "en");
    await page.locator("main #name").fill("Amal");
    await page.locator("main #phone").fill("12");
    await page.locator("main #phone").press("Enter");
    const warning = page.locator("#phone-error");
    await expect(warning).toHaveText(t.formErrors.phoneInvalid);
    const drawn = await warning.evaluate((el) => {
      const own = getComputedStyle(el);
      return {
        size: own.fontSize,
        above: own.paddingBlockStart,
        mark: getComputedStyle(el, "::before").content,
        lines: el.getBoundingClientRect().height / parseFloat(own.lineHeight),
      };
    });
    expect(drawn).toMatchObject({ size: "12px", above: "8px" });
    expect(drawn.mark).toMatch(/^"\* "/);
    expect(drawn.lines).toBeLessThan(2);
    // The asterisk is for the eye: a screen reader is told the words.
    await expect(page.locator("main #phone")).toHaveAccessibleDescription(
      new RegExp(`^${t.formErrors.phoneInvalid.replace(".", "\\.")}`),
    );
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page);
  });

test.describe("with motion", () => {
  /** The card's height in every frame while it goes from one step to the next. */
  const heights = async (page: Page, go: () => Promise<unknown>) => {
    await page.evaluate(() => {
      const form = document.querySelector<HTMLElement>("main form")!.parentElement!;
      const seen: number[] = [];
      Object.assign(window, { seen, morph: 0 });
      new PerformanceObserver((list) => {
        const shifts = list.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        })[];
        for (const { value, hadRecentInput } of shifts)
          if (!hadRecentInput) (window as unknown as { morph: number }).morph += value;
      }).observe({ type: "layout-shift" });
      const look = () => {
        seen.push(form.offsetHeight);
        requestAnimationFrame(look);
      };
      look();
    });
    await go();
    await page.waitForTimeout(700);
    return page.evaluate(() => {
      const { seen, morph } = window as unknown as { seen: number[]; morph: number };
      return { seen, morph };
    });
  };

  test("the card grows into the next step, and what is under it is not flung about", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page);
    await page.getByLabel("Name").fill("Amal");
    await page.locator("#organisation").fill("Haddad Interiors");
    await page.locator("#email").fill("amal@example.com");
    const { seen, morph } = await heights(page, async () => {
      await page.getByLabel("Phone").pressSequentially("0501234567");
      await expect(heading(page, "Where is the property?")).toBeFocused();
    });
    const [from, to] = [seen[0]!, seen.at(-1)!];
    expect(Math.abs(to - from)).toBeGreaterThan(40);
    const [low, high] = [Math.min(from, to), Math.max(from, to)];
    // Some of the way there in at least one frame, and never past either end.
    expect(seen.some((height) => height > low + 2 && height < high - 2)).toBe(true);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(low - 1);
    expect(Math.max(...seen)).toBeLessThanOrEqual(high + 1);
    // The project's limit for a whole visit to a page (CLAUDE.md).
    expect(morph).toBeLessThan(0.05);
  });

  test("and is simply its new height for a visitor who asked for less motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await page.getByLabel("Name").fill("Amal");
    await page.locator("#organisation").fill("Haddad Interiors");
    await page.locator("#email").fill("amal@example.com");
    const { seen } = await heights(page, async () => {
      await page.getByLabel("Phone").pressSequentially("0501234567");
      await expect(heading(page, "Where is the property?")).toBeFocused();
    });
    expect(new Set(seen).size).toBe(2);
  });

  const sliding = (page: Page) =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => a instanceof CSSAnimation && a.animationName.includes("visit-step"))
          .length,
    );

  test("a step slides in, and nothing moves as the page loads", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page);
    expect(await sliding(page)).toBe(0);
    await page.evaluate(() => {
      document.addEventListener("animationstart", ({ animationName }) => {
        if (animationName.includes("visit-step"))
          document.documentElement.dataset["slid"] = animationName;
      });
    });
    await toAddress(page);
    await expect(page.locator("html")).toHaveAttribute("data-slid", /visit-step/);
  });

  test("but not for a visitor who asked for less of it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await toAddress(page);
    expect(await sliding(page)).toBe(0);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  const send = (page: Page) =>
    card(page).getByRole("button", { name: "Book my site visit" }).click();

  test("the steps all show, one under another, and the visit is asked for", async ({ page }) => {
    const name = uniqueName("NoJS visit");
    await page.goto("/visit");
    for (const said of [
      "First, how do we reach you?",
      "Where is the property?",
      "Tell us about the property",
      "When should we come?",
    ])
      await expect(heading(page, said)).toBeVisible();
    await expect(page.getByRole("slider")).toBeHidden();
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Phone").fill("050 123 4567");
    await page.getByLabel("Community or area").fill("Al Barari");
    await fillHome(page);
    await tile(page, "time", "Afternoon").click();
    await page.getByLabel("Preferred date").fill(FIRST);
    await send(page);
    await expect(page.getByRole("heading", { level: 2, name: /pencilled in/ })).toBeVisible();
    await expect(page.getByText(/^You asked for/)).toContainText(
      longDate(FIRST, "en-GB").slice(-4),
    );
    const mail = await sentMail(name);
    expect(line(mail, "Day")).toContain(`(${FIRST})`);
    expect(line(mail, "Time")).toMatch(/^Afternoon/);
  });

  test("every step is laid out as it is with it, one thing under another", async ({ page }) => {
    for (const path of ["/visit", "/ar/visit"]) {
      await page.goto(path);
      const beside = await page.locator("main form > div:has(> [data-heading])").evaluateAll(
        (steps) =>
          steps.flatMap((step) => {
            const parts = [...step.children]
              .map((part) => part.getBoundingClientRect())
              .filter(({ height }) => height > 0);
            return parts.filter((part, i) => i > 0 && part.top < parts[i - 1]!.bottom);
          }).length,
      );
      expect([path, beside]).toEqual([path, 0]);
      expect(await collisions(page)).toEqual([]);
    }
  });

  test("a slip comes back with its words beside it and everything else still there", async ({
    page,
  }) => {
    await page.goto("/visit");
    await page.getByLabel("Name").fill("Amal Haddad");
    await tile(page, "emirate", "Fujairah").click();
    await page.getByLabel("Preferred date").fill(SECOND);
    await send(page);
    await expect(page.locator("#phone-error")).toHaveText("Please enter a phone number or email.");
    for (const name of ["community", "unit", "street"])
      await expect(page.locator(`#${name}-error`)).toHaveText(/^Please enter the /);
    await expect(page.getByLabel("Name")).toHaveValue("Amal Haddad");
    await expect(page.locator('[name="emirate"][value="Fujairah"]')).toBeChecked();
    await expect(page.locator('input[type="date"]')).toHaveValue(SECOND);
  });
});

// Row 186: in Arabic the prefix stood at one end of the row and the digits
// began at the other, so one number read as two things. The two pages with a
// form: the others end on the contact card (Shivanshu, 2026-12-21).
for (const path of ["/ar/visit", "/ar/contact"]) {
  test(`the phone number reads as one number at ${path}`, async ({ page }) => {
    await page.goto(path);
    const field = page.locator("main #phone");
    await field.scrollIntoViewIfNeeded();
    const digits = (await field.boundingBox())!;
    const prefix = (await field.locator("xpath=preceding-sibling::span").boundingBox())!;
    const gap = digits.x - (prefix.x + prefix.width);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(16);
    expect(await field.evaluate((el) => getComputedStyle(el).direction)).toBe("ltr");
  });
}
