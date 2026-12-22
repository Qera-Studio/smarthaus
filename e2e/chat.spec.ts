import { ui } from "../src/content/ui";
import { clock } from "../src/lib/hours";
import { SITE_SETTINGS } from "../sanity/seed/site-settings";
import {
  bannerHere,
  expectAccessible,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
  withConsentDecided,
} from "./checks";
import { expect, test, type Locator, type Page } from "./fixtures";

// The chat box where jsdom cannot see. Its server is faked in the browser (page.route), so nothing
// reaches Meta (src/lib/__tests__/chat.test.ts covers the server); the clock is fixed so "online"
// and "away" are chosen, not the runner's hour.

const en = ui("en").chat;
const ar = ui("ar").chat;
const ALIAS = "Sara";
const ALIAS_AR = "سارة";
const WHATSAPP = SITE_SETTINGS.contact.whatsapp;
const ID = "0f6f6b8e-4c1d-4b2a-9e3f-2a1b3c4d5e6f";
const MINUTE = 60_000;
/** Monday 11:00 in Dubai, in hours; and 20:00, after them. */
const MONDAY_MORNING = new Date("2026-12-14T07:00:00Z");
const MONDAY_NIGHT = new Date("2026-12-14T16:00:00Z");
const { opens, closes } = SITE_SETTINGS.contact.hours;
const UNTIL = clock(closes);
const BACK = en.when(clock(opens), 1, "Tuesday");

type Line = {
  id: string;
  from: "user" | "staff" | "note";
  text: string;
  at: number;
  tick?: "sent" | "delivered" | "read" | "failed";
  translated?: true;
};

/** What the box sent and asked, and what the next poll answers. */
type Fake = {
  messages: Line[];
  whatsapp: boolean;
  email: boolean;
  sent: Record<string, unknown>[];
  asked: Record<string, unknown>[];
};

/** The chat's endpoints, answered in the browser. With `earlier`, a chat already under way. */
async function fakeChat(page: Page, now: Date, earlier: Line[] = []): Promise<Fake> {
  const fake: Fake = { messages: [...earlier], whatsapp: false, email: false, sent: [], asked: [] };
  const note = (text: string) =>
    fake.messages.push({ id: `n${fake.messages.length}`, from: "note", text, at: now.getTime() });
  await page.route(
    (url) => url.pathname === "/api/chat",
    async (route) => {
      const request = route.request();
      if (request.method() === "GET") {
        const { messages, whatsapp, email } = fake;
        return route.fulfill({ json: { messages, whatsapp, email } });
      }
      const body = request.postDataJSON() as { text: string };
      fake.sent.push(body);
      const message: Line = {
        id: `u${fake.messages.length}`,
        from: "user",
        text: body.text,
        at: now.getTime(),
        tick: "sent",
      };
      fake.messages.push(message);
      return route.fulfill({ json: { id: ID, message } });
    },
  );
  await page.route(
    (url) => url.pathname === "/api/chat/handoff",
    async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      fake.asked.push(body);
      if ("email" in body) {
        fake.email = true;
        note("email");
      } else {
        fake.whatsapp = true;
        note("handoff");
      }
      return route.fulfill({ json: { ok: true } });
    },
  );
  if (earlier.length > 0) {
    await page.addInitScript((id) => localStorage.setItem("smarthaus-chat", id), ID);
  }
  return fake;
}

const user = (id: string, text: string, at: number): Line => ({
  id,
  from: "user",
  text,
  at,
  tick: "read",
});
const staff = (id: string, text: string, at: number): Line => ({ id, from: "staff", text, at });
/** The visitor's question two minutes ago, and the reply one minute ago. */
const exchange = (asked: string, replied: string) => [
  user("u1", asked, MONDAY_MORNING.getTime() - 2 * MINUTE),
  staff("s1", replied, MONDAY_MORNING.getTime() - MINUTE),
];

async function visit(page: Page, at: Date, path = "/faq") {
  await page.clock.setFixedTime(at);
  await page.goto(path);
  await expectHydrated(page);
}

const launcher = (page: Page, name: string) => page.getByRole("button", { name });
const dialog = (page: Page, chat = en, alias = ALIAS) =>
  page.getByRole("dialog", { name: chat.title(alias) });

async function openBox(page: Page, name = en.online(ALIAS)) {
  await launcher(page, name).click();
  const box = dialog(page);
  await expect(box).toBeVisible();
  return box;
}

/** The box at rest: its opening slide over, so what is measured is where it stays. */
const settled = (box: Locator) =>
  box.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

/** Sends as a visitor would: Enter under a mouse, the button on a touch screen. */
async function send(page: Page, box: Locator, text: string) {
  const field = box.getByRole("textbox", { name: en.field });
  await field.fill(text);
  if (await finePointer(page)) await field.press("Enter");
  else await box.getByRole("button", { name: en.send, exact: true }).click();
}

const finePointer = (page: Page) => page.evaluate(() => matchMedia("(pointer: fine)").matches);
const viewport = (page: Page) => page.viewportSize()!;

/** The element painted at a locator's centre is the locator or inside it. */
async function onTop(target: Locator) {
  return target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === el || el.contains(hit));
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the WhatsApp link stands in for the box, and works", async ({ page }) => {
    await page.goto("/faq");
    const region = page.getByRole("complementary", { name: en.region });
    await expect(region.getByRole("link")).toHaveAttribute(
      "href",
      new RegExp(`^https://wa\\.me/${WHATSAPP}\\?text=`),
    );
    await expect(page.getByRole("button", { name: en.online(ALIAS) })).toHaveCount(0);
  });

  // The server's HTML already stands aside for the hero's pause button, so
  // nothing shows over it before hydration and fades away after.
  test("on the home page, leaves the hero's corner to its pause button", async ({ page }) => {
    await page.goto("/");
    const region = page.getByRole("complementary", { name: en.region });
    await expect(region.getByRole("link")).toBeHidden();
    await expect(page.locator("[data-hero] [data-pause]")).toBeVisible();
  });
});

test.describe("the launcher", () => {
  for (const [when, at, name, line] of [
    ["in hours", MONDAY_MORNING, en.online(ALIAS), en.person],
    ["after hours", MONDAY_NIGHT, en.awayNow(ALIAS), en.leave],
  ] as const) {
    test(`says "${name}" ${when}, and the consent banner never covers it`, async ({ page }) => {
      await visit(page, at);
      const button = launcher(page, name);
      await expect(button).toBeVisible();
      await expect(button).toContainText(line);
      await bannerHere(page);
      expect(await onTop(button), "something is painted over the launcher").toBe(true);
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(40);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport(page).width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport(page).height);
    });
  }

  for (const [path, lang, name] of [
    ["/faq", "en", en.online(ALIAS)],
    ["/ar/faq", "ar", ar.online(ALIAS_AR)],
  ] as const) {
    test(`stacks above back-to-top, the two apart (${lang})`, async ({ page }) => {
      await withConsentDecided(page);
      await visit(page, MONDAY_MORNING, path);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      const top = page.getByRole("button", { name: ui(lang).backToTop });
      await expect(top).toBeVisible();
      const button = launcher(page, name);
      const [a, b] = [(await button.boundingBox())!, (await top.boundingBox())!];
      expect(a.y + a.height, "the launcher overlaps back-to-top").toBeLessThanOrEqual(b.y);
      expect(await onTop(button)).toBe(true);
      expect(await onTop(top)).toBe(true);
      // Lined up on the edge the page reads towards: the right in English, the left in Arabic.
      const end = (box: { x: number; width: number }) =>
        lang === "ar" ? box.x : box.x + box.width;
      expect(Math.abs(end(a) - end(b))).toBeLessThanOrEqual(1);
      expect(end(a) < viewport(page).width / 2).toBe(lang === "ar");
    });
  }

  // The hero's pause button (WCAG 2.2.2) sits in the launcher's corner: walked down until it has
  // left the screen, nothing of the chat's is ever over any of it.
  for (const banner of [false, true]) {
    test(`never covers the hero's pause button, ${banner ? "with" : "without"} the consent banner`, async ({
      page,
    }) => {
      if (!banner) await withConsentDecided(page);
      await visit(page, MONDAY_MORNING, "/");
      await expect(page.getByRole("region", { name: "Cookie preferences" })).toHaveCount(
        banner ? 1 : 0,
      );
      const covered = await page.locator("[data-hero] [data-pause]").evaluate(async (pause) => {
        const chat = document.querySelector("[data-chat]")!;
        const frames = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const end = pause.getBoundingClientRect().bottom + scrollY;
        const at: number[] = [];
        for (let y = 0; y <= end; y += 20) {
          scrollTo({ top: y, behavior: "instant" });
          await frames();
          const r = pause.getBoundingClientRect();
          const points = [
            [r.left + r.width / 2, r.top + r.height / 2],
            [r.left + 1, r.top + 1],
            [r.right - 1, r.top + 1],
            [r.left + 1, r.bottom - 1],
            [r.right - 1, r.bottom - 1],
          ];
          if (
            points.some(([x, py]) => {
              const hit = document.elementFromPoint(x!, py!);
              return !!hit && chat.contains(hit);
            })
          )
            at.push(y);
        }
        return at;
      });
      expect(covered, "scroll positions where the chat covers the pause button").toEqual([]);
    });
  }

  // The page keeps focus clear of the launcher's corner (globals.scss), where the pause button
  // sits; stood aside, focus on it must not scroll the page, which glides the strip.
  test("keeps no room for itself while it stands aside, so focus on the pause button scrolls nothing", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await visit(page, MONDAY_MORNING, "/");
    await expect(page.getByRole("complementary", { name: en.region })).toHaveAttribute("inert");
    await page.locator("[data-hero] [data-pause]").focus();
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  // The box lives in the layout, so a soft navigation keeps it: it must find the pause button on
  // arrival and let it go on the way out, or it stays out of reach on one page or the other.
  test("finds the pause button after a soft navigation home, and lets it go on the way out", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await visit(page, MONDAY_MORNING, "/about");
    const region = page.getByRole("complementary", { name: en.region });
    const button = launcher(page, en.online(ALIAS));
    await expect(button).toBeVisible();
    await page.evaluate(() => Object.assign(window, { __sameDocument: true }));

    await page.locator("footer").getByRole("link", { name: "Smarthaus, home" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(region).toHaveAttribute("inert");
    await expect(button).toBeHidden();
    await page.locator("[data-hero] [data-pause]").evaluate((pause) => {
      scrollTo({ top: pause.getBoundingClientRect().bottom + scrollY + 1, behavior: "instant" });
    });
    await expect(button).toBeVisible();
    await expect(region).not.toHaveAttribute("inert");

    await page.locator("footer").getByRole("link", { name: "About", exact: true }).first().click();
    await expect(page).toHaveURL(/\/about$/);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await expect(button).toBeVisible();
    await expect(region).not.toHaveAttribute("inert");
    // Still the same document, so both were soft navigations, not loads.
    expect(await page.evaluate(() => "__sameDocument" in window)).toBe(true);
  });

  test("dots a reply the visitor has not seen", async ({ page }) => {
    await fakeChat(page, MONDAY_MORNING, exchange("Hello", "Hi, how can I help?"));
    await visit(page, MONDAY_MORNING);
    await expect(launcher(page, en.online(ALIAS))).toHaveAccessibleName(
      new RegExp(`${en.unread}$`),
    );
  });
});

test.describe("the panel", () => {
  test("fills a phone's screen, or opens in the corner from md, with nothing sideways", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await settled(box);
    const panel = (await box.boundingBox())!;
    const { width, height } = viewport(page);
    if (width < 768) {
      expect(panel).toEqual({ x: 0, y: 0, width, height });
    } else {
      expect(panel.x + panel.width).toBeCloseTo(width - 24, 0);
      expect(panel.y + panel.height).toBeCloseTo(height - 24, 0);
      expect(panel.width).toBeCloseTo(Math.min(448, width - 48), 0);
      expect(panel.height).toBeLessThanOrEqual(704);
    }
    // The field is on screen, under the log, however tall the screen.
    const field = (await box.getByRole("textbox", { name: en.field }).boundingBox())!;
    expect(field.y + field.height).toBeLessThanOrEqual(panel.y + panel.height);
    await expectNoHorizontalOverflow(page);
  });

  test("takes focus to the field under a mouse, to the heading on a touch screen, and back to the launcher on Escape", async ({
    page,
  }) => {
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    if (await finePointer(page)) {
      await expect(box.getByRole("textbox", { name: en.field })).toBeFocused();
    } else {
      // Not the field: a phone's keyboard would cover half the box.
      await expect(box.getByRole("heading", { name: ALIAS })).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(box).toBeHidden();
    await expect(launcher(page, en.online(ALIAS))).toBeFocused();
  });

  test("opens at once for a visitor who asked for less motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    const running = await box.evaluate(
      (el) =>
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === "running" && Number(a.effect?.getTiming().duration) > 1)
          .length,
    );
    expect(running).toBe(0);
  });

  test("on first open, says who answers and until when, offers questions, and passes axe", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await expect(box.getByText(en.hello(ALIAS))).toBeVisible();
    await expect(box.getByText(en.hereToday(UNTIL))).toBeVisible();
    await expect(box.getByText(en.status(UNTIL))).toBeVisible();
    const questions = box.getByRole("list", { name: en.popular });
    await expect(questions.getByRole("button")).toHaveText(en.starters);
    await expectNoEmDash(box);
    await expectAccessible(page, { include: "[role=dialog]" });
  });
});

test.describe("a conversation", () => {
  test("a popular question is sent, the reply comes back under the alias with a card to its page, and passes axe", async ({
    page,
  }) => {
    await withConsentDecided(page);
    const fake = await fakeChat(page, MONDAY_MORNING);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await box.getByRole("button", { name: en.starters[0] }).click();
    await expect
      .poll(() => fake.sent[0])
      .toMatchObject({ text: en.starters[0], page: "/faq", locale: "en" });
    const log = box.getByRole("log", { name: en.messages });
    await expect(log.getByText(en.starters[0]!)).toBeVisible();
    await expect(log.getByText(/^Sent · /)).toBeVisible();

    fake.messages[0]!.tick = "read";
    fake.messages.push(
      staff(
        "s1",
        "It depends on the villa. Everything is on smarthaus.ae/packages",
        MONDAY_MORNING.getTime(),
      ),
    );
    // The next poll, at most four seconds on.
    await expect(log.getByText(ALIAS, { exact: true })).toBeVisible();
    await expect(log.getByText(/^Seen by Sara · /)).toBeVisible();
    const card = log.getByRole("link", { name: /Packages and what’s included/ });
    await expect(card).toHaveAttribute("href", "/packages");
    for (const reply of en.followUps) {
      await expect(log.getByRole("button", { name: reply })).toBeVisible();
    }
    await expect(log.getByText(en.keep(ALIAS))).toBeVisible();
    await expectNoEmDash(box);
    await expectAccessible(page, { include: "[role=dialog]" });
  });

  test("the card opens its page: in sight on a phone, beside the box from md, the chat kept", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await fakeChat(page, MONDAY_MORNING, exchange("Prices?", "All on smarthaus.ae/packages"));
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await box.getByRole("link", { name: /Packages and what’s included/ }).click();
    await expect(page).toHaveURL(/\/packages$/);
    if (viewport(page).width < 768) {
      await expect(box).toBeHidden();
      await openBox(page);
    }
    await expect(dialog(page).getByText("All on smarthaus.ae/packages")).toBeVisible();
  });

  test("Move to WhatsApp opens a new tab with the chat's reference and the last question", async ({
    page,
  }) => {
    await fakeChat(
      page,
      MONDAY_MORNING,
      exchange("A four bed in Arabian Ranches?", "Yes, we do those."),
    );
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    const move = box.getByRole("link", { name: new RegExp(`^${en.move}`) });
    await expect(move).toHaveAttribute("target", "_blank");
    const href = decodeURIComponent((await move.getAttribute("href"))!);
    expect(href).toBe(
      `https://wa.me/${WHATSAPP}?text=${en.waText(ALIAS, "0F6F")}\n\nA four bed in Arabian Ranches?`,
    );
    // The tab itself is WhatsApp's; what the box does is mark the chat.
    await move.evaluate((a) => a.addEventListener("click", (e) => e.preventDefault()));
    await move.click();
    await expect(box.getByText(en.moved)).toBeVisible();
    await expect(box.getByText(en.keep(ALIAS))).toHaveCount(0);
  });

  test("a reply that comes while the visitor reads back is announced by the pill, which takes them down", async ({
    page,
  }) => {
    const start = MONDAY_MORNING.getTime() - 60 * MINUTE;
    const earlier = Array.from({ length: 24 }, (_, i) =>
      i % 2 === 0
        ? user(`u${i}`, `Question ${i}: what about the cinema room?`, start + i * MINUTE)
        : staff(
            `s${i}`,
            `Answer ${i}: yes, that is part of the Elevate package.`,
            start + i * MINUTE,
          ),
    );
    const fake = await fakeChat(page, MONDAY_MORNING, earlier);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    const log = box.getByRole("log", { name: en.messages });
    const position = () =>
      log.evaluate((el) => ({ bottom: el.scrollHeight - el.scrollTop - el.clientHeight }));
    await expect.poll(async () => (await position()).bottom).toBeLessThan(40);

    await log.evaluate((el) => el.scrollTo({ top: 0 }));
    await log.dispatchEvent("scroll");
    fake.messages.push(staff("s99", "Shall I book a site visit?", MONDAY_MORNING.getTime()));
    const pill = box.getByRole("button", { name: en.newMessage });
    await expect(pill).toBeVisible();
    expect((await position()).bottom, "the box pulled the reader down").toBeGreaterThan(40);
    await pill.click();
    await expect.poll(async () => (await position()).bottom).toBeLessThan(40);
    await expect(pill).toBeHidden();
    await expect(log.getByText("Shall I book a site visit?")).toBeInViewport();
  });

  test("the field grows with what is typed, to four lines, then scrolls", async ({ page }) => {
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    const field = box.getByRole("textbox", { name: en.field });
    const height = async () => (await field.boundingBox())!.height;
    const one = await height();
    await field.fill("one\ntwo");
    expect(await height()).toBeGreaterThan(one);
    await field.fill(Array.from({ length: 10 }, (_, i) => `line ${i + 1}`).join("\n"));
    const most = await height();
    const lines = await field.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        line: parseFloat(style.lineHeight),
        scrolls: el.scrollHeight > el.clientHeight,
      };
    });
    expect(lines.scrolls).toBe(true);
    // Four lines and the padding, a border's pixel either way.
    expect(most).toBeLessThanOrEqual(lines.line * 4 + 8 * 2 + 2 + 1);
  });
});

test.describe("after hours", () => {
  test("a question is taken for the morning, the form is offered and passes axe, and an email is taken", async ({
    page,
  }) => {
    await withConsentDecided(page);
    const fake = await fakeChat(page, MONDAY_NIGHT);
    await visit(page, MONDAY_NIGHT);
    const box = await openBox(page, en.awayNow(ALIAS));
    await expect(box.getByText(en.awayTitle(ALIAS, BACK))).toBeVisible();
    await expect(box.getByText(en.statusAway(BACK))).toBeVisible();
    await send(page, box, "Do you install in Arabian Ranches 3?");
    await expect.poll(() => fake.sent.length).toBe(1);

    const form = box.getByRole("form", { name: en.capture.title });
    await expect(form).toBeVisible();
    await expectAccessible(page, { include: "[role=dialog]" });

    await form.getByText(en.capture.email, { exact: true }).click();
    await expect(form.getByRole("radio", { name: en.capture.email })).toBeChecked();
    await form.getByRole("textbox", { name: en.capture.labelEmail }).fill("amal@example.com");
    await form.getByRole("button", { name: en.capture.submit }).click();
    await expect.poll(() => fake.asked).toEqual([{ id: ID, email: "amal@example.com" }]);
    await expect(box.getByText(en.capture.doneEmail(ALIAS))).toBeVisible();
    await expect(form).toBeHidden();
  });

  test("No thanks leaves the question waiting, and the form does not come back", async ({
    page,
  }) => {
    await fakeChat(page, MONDAY_NIGHT);
    await visit(page, MONDAY_NIGHT);
    const box = await openBox(page, en.awayNow(ALIAS));
    await send(page, box, "Do you do cinema rooms?");
    await box.getByRole("button", { name: en.capture.decline }).click();
    await expect(box.getByText(en.capture.declined(ALIAS))).toBeVisible();
    await page.reload();
    await expectHydrated(page);
    await openBox(page, en.awayNow(ALIAS));
    await expect(dialog(page).getByText(en.capture.declined(ALIAS))).toBeVisible();
    await expect(dialog(page).getByRole("form")).toHaveCount(0);
  });
});

test.describe("in Arabic", () => {
  test("the box mirrors: the launcher and panel on the left, the card's arrow pointing left", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await fakeChat(page, MONDAY_MORNING, exchange("كم السعر؟", "كل شيء على smarthaus.ae/packages"));
    await visit(page, MONDAY_MORNING, "/ar/faq");
    const button = launcher(page, ar.online(ALIAS_AR));
    await expect(button).toBeVisible();
    const { width } = viewport(page);
    expect((await button.boundingBox())!.x).toBeLessThan(width / 2);

    await button.click();
    const box = dialog(page, ar, ALIAS_AR);
    await expect(box).toBeVisible();
    if (width >= 768) expect((await box.boundingBox())!.x).toBeCloseTo(24, 0);
    const card = box.getByRole("link", { name: new RegExp(ar.links["/packages"]!) });
    await expect(card).toHaveAttribute("href", "/ar/packages");
    const arrow = card.locator("svg").last();
    expect(await arrow.evaluate((el) => getComputedStyle(el).scale)).toBe("-1 1");
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page, { include: "[role=dialog]" });
  });

  test("a reply Claude translated says so under its time, with nothing sideways", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await fakeChat(page, MONDAY_MORNING, [
      user("u1", "kam alsi3r?", MONDAY_MORNING.getTime() - 2 * MINUTE),
      {
        ...staff("s1", "الأسعار كلها على smarthaus.ae/packages", MONDAY_MORNING.getTime() - MINUTE),
        translated: true,
      },
    ]);
    await visit(page, MONDAY_MORNING, "/ar/faq");
    await launcher(page, ar.online(ALIAS_AR)).click();
    const box = dialog(page, ar, ALIAS_AR);
    await expect(box.getByText(ar.translated)).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page, { include: "[role=dialog]" });
  });
});

test.describe("on a phone", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name === "Desktop Chrome", "the box covers the screen below md");
  });

  test("nothing is painted over the open box's controls: not the nav, not the consent banner", async ({
    page,
  }) => {
    await visit(page, MONDAY_MORNING);
    await bannerHere(page);
    const box = await openBox(page);
    await settled(box);
    await box.getByRole("textbox", { name: en.field }).fill("Hello");
    for (const control of [
      box.getByRole("button", { name: en.closeChat }),
      box.getByRole("textbox", { name: en.field }),
      box.getByRole("button", { name: en.send, exact: true }),
      box.getByRole("button", { name: en.starters[0] }),
    ]) {
      expect(await onTop(control), `covered: ${await control.textContent()}`).toBe(true);
    }
  });
});

// Until 2026-12-20 it lay over "About" in the open phone menu and took every tap (row 181).
test.describe("beside the open phone menu", () => {
  test.use({ viewport: { width: 360, height: 780 } });

  // The site's bar: the open box has a <header> of its own.
  const bar = (page: Page) => page.locator("header[data-site-nav]");
  const menuButton = (page: Page, name: string) => bar(page).getByRole("button", { name });
  const menuLinks = (page: Page) =>
    bar(page).locator("nav ul").first().locator("> li > :is(a, button)");

  for (const [path, lang, name] of [
    ["/faq", "en", en.online(ALIAS)],
    ["/ar/faq", "ar", ar.online(ALIAS_AR)],
  ] as const) {
    test(`the launcher stands aside, out of the tab order, and comes back to its place (${lang})`, async ({
      page,
    }) => {
      const { nav } = ui(lang);
      await withConsentDecided(page);
      await visit(page, MONDAY_MORNING, path);
      const button = launcher(page, name);
      await expect(button).toBeVisible();
      const place = await button.boundingBox();

      await menuButton(page, nav.openMenu).click();
      await expect(button).toBeHidden();
      // Solutions, Packages, About and Contact (Shivanshu, 2026-12-21).
      await expect(menuLinks(page)).toHaveCount(4);
      await expect(menuLinks(page).last()).toBeVisible();
      for (const link of await menuLinks(page).all()) {
        await expect.poll(() => onTop(link), await link.innerText()).toBe(true);
      }
      // Hidden from the keyboard too: it takes no focus even when asked.
      const chat = page.locator("[data-chat]");
      expect(
        await chat.locator("button").evaluate((el) => {
          el.focus();
          return document.activeElement === el;
        }),
      ).toBe(false);

      await menuButton(page, nav.closeMenu).click();
      await expect(button).toBeVisible();
      await expect(button).toHaveCSS("opacity", "1");
      await expect.poll(() => button.boundingBox()).toEqual(place);
    });
  }

  test("a message half typed is still there after the menu has been open", async ({ page }) => {
    await withConsentDecided(page);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await box.getByRole("textbox", { name: en.field }).fill("Do you fit gates");
    await box.getByRole("button", { name: en.closeChat }).click();
    await menuButton(page, "Open menu").click();
    await expect(launcher(page, en.online(ALIAS))).toBeHidden();
    await menuButton(page, "Close menu").click();
    await openBox(page);
    await expect(box.getByRole("textbox", { name: en.field })).toHaveValue("Do you fit gates");
  });

  // From md the box is a panel in the corner, so the menu can open beside it.
  test("a box open on a tablet stays open, with what was typed", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 1000 });
    await withConsentDecided(page);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    const field = box.getByRole("textbox", { name: en.field });
    await field.fill("Do you fit gates");
    await menuButton(page, "Open menu").dispatchEvent("click");
    await expect(bar(page)).toHaveAttribute("data-open", "true");
    await expect(box).toBeVisible();
    await expect(field).toHaveValue("Do you fit gates");
  });
});

test.describe("by keyboard", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "Desktop Chrome", "Tab reaches links only in Chromium");
  });

  test("Tab walks the open box in reading order, each stop with a visible ring, the honeypot never one", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await visit(page, MONDAY_MORNING);
    // By keyboard from the start: a browser shows a focus ring only then.
    await launcher(page, en.online(ALIAS)).focus();
    await page.keyboard.press("Enter");
    const close = dialog(page).getByRole("button", { name: en.closeChat });
    for (
      let i = 0;
      i < 8 && !(await close.evaluate((el) => el === document.activeElement));
      i += 1
    ) {
      await page.keyboard.press("Shift+Tab");
    }
    await expect(close).toBeFocused();
    const stops: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const stop = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        if (!el.closest("[role=dialog]")) return null;
        const style = getComputedStyle(el);
        const ring =
          (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2) ||
          // The field's ring is its box's border, which darkens on focus.
          (el.tagName === "TEXTAREA" &&
            getComputedStyle(el.parentElement!).borderTopColor !== "rgba(0, 0, 0, 0)");
        const name = el.getAttribute("aria-label") || el.textContent?.trim() || el.tagName;
        return ring ? name : `${name} (no ring)`;
      });
      if (stop === null) break;
      stops.push(stop);
      await page.keyboard.press("Tab");
    }
    expect(stops).toEqual([
      en.closeChat,
      ...en.starters,
      // The field has no name of its own: its label is a <label>.
      "TEXTAREA",
      // Send is off while the field is blank, so it is not a stop.
      `${en.preferWhatsApp}${ui("en").newTab}`,
    ]);
  });

  test("the reply-by choice moves with the arrow keys, and the field follows it", async ({
    page,
  }) => {
    await fakeChat(page, MONDAY_NIGHT);
    await visit(page, MONDAY_NIGHT);
    const box = await openBox(page, en.awayNow(ALIAS));
    await send(page, box, "Do you do cinema rooms?");
    const form = box.getByRole("form", { name: en.capture.title });
    await form.getByRole("radio", { name: en.capture.whatsapp }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(form.getByRole("radio", { name: en.capture.email })).toBeChecked();
    await expect(form.getByRole("radio", { name: en.capture.email })).toBeFocused();
    await expect(form.getByRole("textbox", { name: en.capture.labelEmail })).toHaveAttribute(
      "type",
      "email",
    );
    await page.keyboard.press("ArrowLeft");
    await expect(form.getByRole("textbox", { name: en.capture.labelWhatsapp })).toHaveAttribute(
      "type",
      "tel",
    );
  });
});

test.describe("what a visitor may send and come back to", () => {
  test("a long word with no spaces wraps in its bubble; nothing scrolls sideways", async ({
    page,
  }) => {
    const long = `https://example.com/${"a".repeat(180)}`;
    await fakeChat(page, MONDAY_MORNING, [
      user("u1", long, MONDAY_MORNING.getTime() - MINUTE),
      staff("s1", "9".repeat(120), MONDAY_MORNING.getTime()),
    ]);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await settled(box);
    const log = box.getByRole("log", { name: en.messages });
    const wide = await log.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(wide, "the log scrolls sideways").toBeLessThanOrEqual(0);
    for (const text of [long, "9".repeat(120)]) {
      const bubble = (await log.getByText(text).boundingBox())!;
      const panel = (await box.boundingBox())!;
      expect(bubble.x).toBeGreaterThanOrEqual(panel.x);
      expect(bubble.x + bubble.width).toBeLessThanOrEqual(panel.x + panel.width);
    }
    await expectNoHorizontalOverflow(page);
  });

  test("comes back after a reload, and on another page, with what was said", async ({ page }) => {
    const fake = await fakeChat(page, MONDAY_MORNING);
    await visit(page, MONDAY_MORNING);
    let box = await openBox(page);
    await send(page, box, "Do you do cinema rooms?");
    await expect(box.getByText(/^Sent · /)).toBeVisible();
    fake.messages.push(staff("s1", "We do.", MONDAY_MORNING.getTime()));

    await page.reload();
    await expectHydrated(page);
    box = await openBox(page);
    await expect(box.getByText("Do you do cinema rooms?")).toBeVisible();
    await expect(box.getByText("We do.")).toBeVisible();

    await page.goto("/about");
    await expectHydrated(page);
    box = await openBox(page);
    await expect(box.getByText("We do.")).toBeVisible();
    await send(page, box, "Great, how much?");
    await expect.poll(() => fake.sent.at(-1)).toMatchObject({ page: "/about" });
  });
});

test.describe("a message that does not send", () => {
  // The refusal the test sets up, as the browser logs it.
  test.use({ consoleAllow: [/status of 500 .*\/api\/chat\)$/] });

  test("a message that did not send says so under it, and a tap sends it again", async ({
    page,
  }) => {
    const fake = await fakeChat(page, MONDAY_MORNING);
    let refuse = true;
    await page.route(
      (url) => url.pathname === "/api/chat",
      (route) =>
        refuse && route.request().method() === "POST"
          ? route.fulfill({ status: 500, body: "" })
          : route.fallback(),
    );
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await send(page, box, "Are you there?");
    const alert = box.getByRole("alert");
    await expect(alert).toHaveText(new RegExp(`^${en.failed}`));
    await expect(alert.getByRole("link")).toHaveAttribute("href", /^https:\/\/wa\.me\//);
    // What was typed is back in the field, so trying again is one press.
    await expect(box.getByRole("textbox", { name: en.field })).toHaveValue("Are you there?");

    refuse = false;
    await box.getByRole("button", { name: en.notSent }).click();
    await expect(box.getByText(/^Sent · /)).toBeVisible();
    await expect(alert).toBeHidden();
    await expect(box.getByRole("log").getByText("Are you there?")).toHaveCount(1);
    expect(fake.sent).toHaveLength(1);
  });
});

test.describe("at 200% zoom @zoom", () => {
  test("the box fills the screen with its name, the messages and the field all in reach", async ({
    page,
  }) => {
    await withConsentDecided(page);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await settled(box);
    const { width, height } = viewport(page);
    expect(await box.boundingBox()).toEqual({ x: 0, y: 0, width, height });
    for (const part of [
      box.getByRole("heading", { name: ALIAS }),
      box.getByRole("button", { name: en.closeChat }),
      box.getByRole("log", { name: en.messages }),
      box.getByRole("textbox", { name: en.field }),
    ]) {
      await expect(part).toBeInViewport();
    }
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("in Arabic, after hours", () => {
  test("a number or an address is typed left to right in a right-to-left page", async ({
    page,
  }) => {
    await fakeChat(page, MONDAY_NIGHT);
    await visit(page, MONDAY_NIGHT, "/ar/faq");
    await launcher(page, ar.awayNow(ALIAS_AR)).click();
    const box = dialog(page, ar, ALIAS_AR);
    await box.getByRole("textbox", { name: ar.field }).fill("هل تركبون في المرابع العربية؟");
    await box.getByRole("button", { name: ar.send, exact: true }).click();
    const form = box.getByRole("form", { name: ar.capture.title });
    await expect(form).toBeVisible();
    const reach = form.getByRole("textbox", { name: ar.capture.labelWhatsapp });
    expect(await reach.evaluate((el) => getComputedStyle(el).direction)).toBe("ltr");
    await expect(reach).toHaveAttribute("placeholder", ar.capture.placeholderWhatsapp);
    await expectAccessible(page, { include: "[role=dialog]" });
  });
});

test.describe("a visitor in London", () => {
  test.use({ timezoneId: "Europe/London" });

  test("sees each message's time in their own time, and the hours in Dubai's", async ({ page }) => {
    await fakeChat(page, MONDAY_MORNING);
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    await expect(box.getByText(en.status(UNTIL))).toBeVisible();
    await send(page, box, "Hello from London");
    // 07:00 in London is 11:00 in Dubai.
    await expect(box.getByText(en.sentAt("07:00"))).toBeVisible();
  });
});

test.describe("scrolling", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "Desktop Chrome", "a mouse wheel, on a desktop");
  });

  test("the log keeps its scroll to itself, and the page beside the box still scrolls", async ({
    page,
  }) => {
    await withConsentDecided(page);
    const start = MONDAY_MORNING.getTime() - 60 * MINUTE;
    await fakeChat(
      page,
      MONDAY_MORNING,
      Array.from({ length: 24 }, (_, i) =>
        i % 2 === 0
          ? user(`u${i}`, `Question ${i} about the villa`, start + i * MINUTE)
          : staff(`s${i}`, `Answer ${i}, with a little more to say`, start + i * MINUTE),
      ),
    );
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    const log = box.getByRole("log", { name: en.messages });
    await expect
      .poll(() => log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight))
      .toBeLessThan(40);

    // At the log's end, more wheel does not reach the page behind.
    const before = await page.evaluate(() => scrollY);
    await log.hover();
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBe(before);

    // Beside the box, the page is the page: the box is not modal on a desktop.
    await page.mouse.move(40, 300);
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before);
    await expect(box).toBeVisible();
  });
});

test.describe("in Arabic, the times", () => {
  test("are in Latin digits, as the rest of the Arabic site writes them", async ({ page }) => {
    await fakeChat(page, MONDAY_MORNING, exchange("مرحبا", "أهلًا"));
    await visit(page, MONDAY_MORNING, "/ar/faq");
    await launcher(page, ar.online(ALIAS_AR)).click();
    const box = dialog(page, ar, ALIAS_AR);
    const times = await box.locator("time").allTextContents();
    expect(times.length).toBeGreaterThan(0);
    // A 12-hour clock with ص or م, after a space WebKit writes as a narrow no-break one or a
    // direction mark.
    for (const time of times) expect(time).toMatch(/^[0-9]{1,2}:[0-9]{2}\P{L}+[صم]$/u);
    expect(await box.textContent()).not.toMatch(/[٠-٩۰-۹]/);
  });
});

test.describe("forced colours @forced-colors", () => {
  test("every bubble and the message box keep an edge when backgrounds go", async ({ page }) => {
    await withConsentDecided(page);
    await fakeChat(page, MONDAY_MORNING, exchange("Prices?", "It depends on the villa."));
    await visit(page, MONDAY_MORNING);
    const box = await openBox(page);
    const edges = box.locator("[class*=bubble], :has(> textarea)");
    await expect(edges).toHaveCount(3);
    const missing = await edges.evaluateAll((els) =>
      els
        .filter((el) => {
          const s = getComputedStyle(el);
          return s.borderTopStyle === "none" || parseFloat(s.borderTopWidth) === 0;
        })
        .map((el) => el.textContent),
    );
    expect(missing, "no visible edge in forced colours").toEqual([]);
  });

  // Each shows focus by its edge's colour alone, which forced colours replace:
  // the transparent ring is the one they draw.
  test("the message box and the reply field show focus by a ring", async ({ page }) => {
    await withConsentDecided(page);
    await fakeChat(page, MONDAY_NIGHT);
    await visit(page, MONDAY_NIGHT);
    const box = await openBox(page, en.awayNow(ALIAS));
    const ring = async (el: Locator) => {
      const [style, width, color, canvas] = await el.evaluate((e) => {
        const s = getComputedStyle(e);
        return [
          s.outlineStyle,
          s.outlineWidth,
          s.outlineColor,
          getComputedStyle(document.body).backgroundColor,
        ];
      });
      expect(style).toBe("solid");
      expect(parseFloat(width!)).toBeGreaterThanOrEqual(2);
      expect(color).not.toBe(canvas);
    };
    await box.locator("textarea").focus();
    await ring(box.locator(":has(> textarea)"));
    await send(page, box, "Do you do cinema rooms?");
    const reply = box
      .getByRole("form", { name: en.capture.title })
      .getByRole("textbox", { name: en.capture.labelWhatsapp });
    await reply.focus();
    await ring(reply);
  });

  // Filled with no edge, so with the fill gone each was only its words.
  test("the filled controls keep an edge when their fill goes", async ({ page }) => {
    await withConsentDecided(page);
    await fakeChat(page, MONDAY_NIGHT);
    await visit(page, MONDAY_NIGHT);
    const edge = (el: Locator) =>
      el.evaluate(
        (e) => `${getComputedStyle(e).borderTopStyle} ${getComputedStyle(e).borderTopWidth}`,
      );
    expect(await edge(launcher(page, en.awayNow(ALIAS)))).toBe("solid 1px");
    const box = await openBox(page, en.awayNow(ALIAS));
    expect(await edge(box.getByRole("button", { name: en.send, exact: true }))).toBe("solid 1px");
    await send(page, box, "Do you do cinema rooms?");
    const form = box.getByRole("form", { name: en.capture.title });
    expect(await edge(form.getByRole("button", { name: en.capture.submit }))).toBe("solid 1px");
  });

  // The choice is a fill, which forced colours take away: the system's
  // selected colours show it instead.
  test("the reply-by choice shows which is picked", async ({ page }) => {
    await withConsentDecided(page);
    await fakeChat(page, MONDAY_NIGHT);
    await visit(page, MONDAY_NIGHT);
    const box = await openBox(page, en.awayNow(ALIAS));
    await send(page, box, "Do you do cinema rooms?");
    const form = box.getByRole("form", { name: en.capture.title });
    const option = (name: string) =>
      form.locator("label").filter({ has: page.getByRole("radio", { name }) });
    await form.getByText(en.capture.email, { exact: true }).click();
    await expect(form.getByRole("radio", { name: en.capture.email })).toBeChecked();
    // What shows behind each: its own ground, or the first one painted under it.
    const paint = (el: Locator) =>
      el.evaluate((e) => {
        let at: Element | null = e;
        const ground = (box: Element) => getComputedStyle(box).backgroundColor;
        while (at && /^rgba\(.*, 0\)$|transparent/.test(ground(at))) at = at.parentElement;
        return [ground(at ?? document.documentElement), getComputedStyle(e).color];
      });
    const [[on, onInk], [off]] = [
      await paint(option(en.capture.email)),
      await paint(option(en.capture.whatsapp)),
    ];
    expect(on).not.toBe(off);
    expect(onInk).not.toBe(on);
  });
});
