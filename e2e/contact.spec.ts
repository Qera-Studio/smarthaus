import { test, expect } from "./fixtures";
import {
  expectAccessible,
  expectFaqButton,
  expectHydrated,
  expectNoEmDash,
  expectNoHorizontalOverflow,
} from "./checks";

/**
 * The contact page — the site's only conversion event.
 *
 * What matters here is the form's behaviour under the three outcomes that are
 * invisible to a DOM assertion: a valid submission confirms with the details
 * the visitor typed, an invalid one names the specific field and puts focus
 * there, and a bot filling the honeypot is neither told nor delivered.
 */

test.beforeEach(async ({ page }) => {
  await page.goto("/contact");
});

/**
 * Every locator is scoped to main. The footer carries its own (disabled) email
 * field on every page, so an unscoped getByLabel("Email") is ambiguous — and
 * "the page has two email inputs" is a fact about the layout, not a bug to
 * design the page around.
 */
const form = (page: import("@playwright/test").Page) => page.locator("main");

test("responds with one h1 and is indexable", async ({ page }) => {
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { level: 1, name: "Contact our team in Dubai" }),
  ).toBeVisible();
  // The placeholder's noindex must be gone, or the real page never ranks.
  const robots = await page.locator('head meta[name="robots"]').getAttribute("content");
  expect(robots).toMatch(/^index, follow/);
  expect(robots).not.toContain("noindex");
});

test("passes axe accessibility checks", async ({ page }) => {
  await expectAccessible(page);
});

test("no em dashes in the copy, including the collapsed FAQ answers", async ({ page }) => {
  // The same house rule the legal and placeholder pages assert. textContent,
  // not innerText: a closed <details> hides its answer from the rendered text,
  // so innerText alone would let an em dash through in exactly the copy most
  // likely to be pasted in from elsewhere.
  await expectNoEmDash(page.locator("main"));
});

test("a valid submission confirms with the name and number given", async ({ page }) => {
  await form(page).getByLabel("Name").fill("Nadia");
  await form(page).getByLabel("Phone").fill("0543755150");
  await form(page).getByLabel("Email").fill("nadia@example.com");
  await form(page).getByLabel("What are you looking for?").selectOption("Smart home for my villa");

  await page.getByRole("button", { name: "Send your message" }).click();

  const status = page.getByRole("status");
  await expect(status).toBeVisible();
  // Both values are echoed back by the action, because the form is gone by the
  // time this renders and the copy interpolates them.
  await expect(status).toContainText("Thanks, Nadia");
  // A local 05… number typed in comes back as the canonical +971… form. The
  // copy promises a call on this number, so it has to be the number we stored.
  await expect(status).toContainText("+971543755150");
  // Six hours is what Shivanshu confirmed for every enquiry (2026-12-21).
  await expect(status).toContainText("We’ll call or message you on +971543755150 within 6 hours.");

  // The form is replaced, not merely hidden.
  await expect(form(page).getByLabel("Name")).toHaveCount(0);
  await expect(status.getByRole("link", { name: /WhatsApp/i })).toBeVisible();

  // Spacing, at the client's call (2026-10-06): the body at the normal line
  // height, 32px above the WhatsApp button, and 24px above the solutions link.
  const body = status.getByText("If you’d rather not wait");
  const lineHeight = await body.evaluate((el) => {
    const style = getComputedStyle(el);
    return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
  });
  expect(lineHeight).toBeCloseTo(1.5, 2);
  const [bodyBottom, buttonTop] = await Promise.all([
    body.evaluate((el) => el.getBoundingClientRect().bottom),
    status
      .getByRole("link", { name: /WhatsApp/i })
      .evaluate((el) => el.getBoundingClientRect().top),
  ]);
  expect(Math.round(buttonTop - bodyBottom)).toBe(32);
  // The homepage's hardware, not the coming-soon /solutions (2026-12-12).
  await expect(status.getByRole("link", { name: "See what we install" })).toHaveAttribute(
    "href",
    "/#hardware",
  );
  await expect(status.getByRole("link", { name: "See what we install" })).toHaveCSS(
    "margin-top",
    "24px",
  );
});

test("an empty submission names both required fields and focuses the first", async ({ page }) => {
  // Focus management is client behaviour: tap only once it is live. On CI's
  // WebKit runner a tap before hydration went down the no-JS path instead.
  await expectHydrated(page);
  await page.getByRole("button", { name: "Send your message" }).click();

  // Each field's own message (the summary above repeats them as links).
  await expect(page.locator("#name-error")).toHaveText(
    "Add your name so we know who we're calling.",
  );
  await expect(page.locator("#phone-error")).toHaveText(
    "Add a phone number so we can call you back.",
  );

  // Focus must move to the first failing field, or a keyboard user is left at
  // the submit button with errors above them they were never told about.
  await expect(form(page).getByLabel("Name")).toBeFocused();

  // The form is still there.
  await expect(page.getByRole("button", { name: "Send your message" })).toBeVisible();
});

test("a badly formatted number is rejected on format, not presence", async ({ page }) => {
  await form(page).getByLabel("Name").fill("Ravi");
  await form(page).getByLabel("Phone").fill("+445551234567");

  await page.getByRole("button", { name: "Send your message" }).click();

  await expect(page.locator("#phone-error")).toHaveText("Please enter a valid UAE mobile number.");
  await expect(form(page).getByLabel("Phone")).toBeFocused();
});

test("the honeypot rejects silently, with no error shown", async ({ page }) => {
  await form(page).getByLabel("Name").fill("Definitely A Human");
  await form(page).getByLabel("Phone").fill("0543755150");
  // A real visitor can never reach this field: it is visually hidden, out of
  // the tab order, and aria-hidden. Only a form-filling bot sets it.
  await page.locator('main input[name="extra"]').fill("Spam Co");

  await page.getByRole("button", { name: "Send your message" }).click();

  // Success shape, so the bot learns nothing about why it failed...
  await expect(page.getByRole("status")).toBeVisible();
  // ...and no error is surfaced. Scoped to main: Next mounts its own
  // route-announcer with role="alert" on every page, which is not ours.
  await expect(form(page).getByRole("alert")).toHaveCount(0);
});

test("the honeypot is hidden from everyone who is not a bot", async ({ page }) => {
  const honeypot = page.locator('main input[name="extra"]');
  await expect(honeypot).toHaveAttribute("tabindex", "-1");
  await expect(honeypot).toHaveAttribute("autocomplete", "off");
  // Clipped to a 1px box rather than display:none, which a bot would skip.
  await expect(honeypot).not.toBeInViewport();
});

test("every FAQ opens by keyboard", async ({ page }) => {
  const questions = page.locator("summary");
  const count = await questions.count();
  expect(count).toBe(5);

  for (let i = 0; i < count; i += 1) {
    const summary = questions.nth(i);
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(summary.locator("xpath=..")).toHaveAttribute("open", "");
  }
});

test("carries its questions as FAQPage structured data", async ({ page }) => {
  // Withheld until every answer was confirmed (Shivanshu, 2026-11-19), so the
  // assertion inverted rather than went.
  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  const faq = blocks.map((b) => JSON.parse(b)).find((b) => b["@type"] === "FAQPage");
  const questions = await page.locator("details summary").allTextContents();
  expect(faq.mainEntity.map((q: { name: string }) => q.name)).toEqual(
    questions.map((q) => q.trim()),
  );
  expect(blocks.join("")).not.toMatch(/\bfree\b|paid visit|credited in full/i);
});

test("the page quotes no price", async ({ page }) => {
  // The prices are on /packages, the one place they change.
  await expect(page.locator("main")).not.toContainText(/AED|\d,\d{3}/);
  const answers = (await page.locator("details p").allTextContents()).join(" ");
  expect(answers).not.toMatch(/AED|\d,\d{3}/);
});

test("the FAQ states the confirmed founding year, and not what a visit costs", async ({ page }) => {
  // 2019, Maple Technologies' year: the same team, ownership and operations
  // as Smarthaus (Shivanshu, 2026-11-19). Read from the DOM, not innerText: a
  // closed <details> correctly excludes its answer from the rendered text.
  const copy = (await page.locator("details p").allTextContents()).join(" ");
  expect(copy).toContain("SIRA-licensed Dubai company operating since 2019");
  expect(copy).toContain("No. If you decide not to go ahead, you keep the report.");
  expect(copy).not.toMatch(/\bfree\b|\bowe\b/i);
  expect(copy).not.toContain("[YEAR]");
});

// The hours under Get in touch (2026-12-12), and the FAQs' button to every
// question, after them since 2026-12-19. Location's heading stands alone again, its address in the dark
// card beside the photo (checklist 149, below).
test.describe("what the sections carry beside their headings", () => {
  test("the opening hours, under Get in touch", async ({ page }) => {
    await expect(page.locator("section[aria-labelledby='get-in-touch'] h2 + *")).toHaveText(
      /\d(am|pm) to \d/,
    );
  });

  test("a button to every question, after the FAQs", async ({ page }) => {
    const button = page
      .locator("section[aria-labelledby='faqs']")
      .getByRole("link", { name: "All questions" });
    await expectFaqButton(button, page);
    await button.click();
    await expect(page).toHaveURL(/\/faq$/);
  });
});

// Restored 2026-12-19 (checklist 149, Shivanshu): the address and the way
// there in one dark card, beside the Dubai picture from md and under it on a
// phone, as it was before 2026-12-12.
test.describe("the location card", () => {
  const section = (page: import("@playwright/test").Page) =>
    page.locator("section[aria-labelledby='location']");
  const card = (page: import("@playwright/test").Page) =>
    section(page).locator("[data-ground='dark']");

  test("holds the address and the directions, with the heading alone", async ({ page }) => {
    // The heading is the section's own child, with nothing beside it.
    await expect(section(page).locator(":scope > h2")).toHaveCount(1);
    await expect(section(page).locator(":scope > h2 + div > *")).toHaveCount(2);
    await expect(card(page).locator("address")).toHaveText(/Dubai/);
    await expect(card(page).getByRole("link", { name: "Get directions" })).toBeVisible();
  });

  test("sits beside the picture from md, as tall and as wide, and under it on a phone", async ({
    page,
    isMobile,
  }) => {
    const photo = (await section(page).locator("img").boundingBox())!;
    const box = (await card(page).boundingBox())!;
    if (isMobile) {
      expect(box.y).toBeGreaterThanOrEqual(photo.y + photo.height);
      return;
    }
    expect(box.x).toBeGreaterThan(photo.x + photo.width);
    expect(Math.abs(box.width - photo.width)).toBeLessThan(1);
    expect(Math.abs(box.height - photo.height)).toBeLessThan(1);
    // The ratio is on the row: two 3:4 panels and the gap between them, 3:2.
    const row = box.x + box.width - photo.x;
    expect(Math.abs(row / photo.height - 3 / 2)).toBeLessThan(0.01);
  });

  test("keeps its words at 4.5:1 and the button's edge at 3:1 on its ground", async ({ page }) => {
    const colours = await card(page).evaluate((el) => {
      const rgb = (value: string) =>
        value
          .match(/[\d.]+/g)!
          .slice(0, 3)
          .map(Number);
      const link = el.querySelector("a")!;
      return {
        ground: rgb(getComputedStyle(el).backgroundColor),
        address: rgb(getComputedStyle(el.querySelector("address")!).color),
        link: rgb(getComputedStyle(link).color),
        edge: rgb(getComputedStyle(link).borderTopColor),
      };
    });
    const linear = (v: number) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ([r, g, b]: number[]) =>
      0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!);
    const ratio = (a: number[], b: number[]) => {
      const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (light! + 0.05) / (dark! + 0.05);
    };
    expect(ratio(colours.address, colours.ground)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colours.link, colours.ground)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colours.edge, colours.ground)).toBeGreaterThanOrEqual(3);
  });

  test("tells the cursor its ground is dark, and passes axe", async ({ page }) => {
    await expect(card(page)).toHaveCount(1);
    await expectAccessible(page, { include: "section[aria-labelledby='location']" });
  });
});

test("the directions link opens safely off-site", async ({ page }) => {
  const link = page.getByRole("link", { name: "Get directions" });
  await expect(link).toHaveAttribute("href", /maps\.app\.goo\.gl/);
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(link).toHaveAttribute("target", "_blank");
});

// The email is the longest of the three and the one that broke: in a half-width
// section it had 464px of row for 484px of text and wrapped mid-domain, so the
// address read "contact@mapletech.a / e". Height against line-height rather than
// a screenshot, because the failure is a second line and nothing else.
test("every contact channel stays on one line", async ({ page }) => {
  const values = page.locator("section[aria-labelledby='get-in-touch'] li a");
  await expect(values).toHaveCount(3);

  for (const value of await values.all()) {
    const lines = await value.evaluate((el) => {
      const style = getComputedStyle(el);
      const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
      return Math.round(el.getBoundingClientRect().height / lineHeight);
    });
    expect(lines, `${await value.textContent()} wrapped`).toBe(1);
  }
});

// Every section on the page pairs a title on the left with its content on the
// right. The channels sit there as three columns, label over value, with the
// labels on one line and the values on another (2026-10-04).
test("puts the contact channels in the right column, three across, label over value", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the two-column page starts at lg");
  await page.setViewportSize({ width: 1440, height: 900 });
  const section = page.locator("section[aria-labelledby='get-in-touch']");
  const rows = await section.locator("li").evaluateAll((els) =>
    els.map((li) => {
      const at = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), right: Math.round(r.right) };
      };
      return { label: at(li.querySelector("span")!), value: at(li.querySelector("a")!) };
    }),
  );
  const column = await page
    .locator("section[aria-labelledby='location'] > div:last-child")
    .evaluate((el) => Math.round(el.getBoundingClientRect().x));

  expect(rows).toHaveLength(3);
  // Starts at the right column's edge, and runs left to right.
  expect(rows[0]!.label.x).toBe(column);
  expect(rows[1]!.label.x).toBeGreaterThan(rows[0]!.label.right);
  expect(rows[2]!.label.x).toBeGreaterThan(rows[1]!.value.right);
  // One line of labels, one line of values below them.
  expect(new Set(rows.map((r) => r.label.y)).size).toBe(1);
  expect(new Set(rows.map((r) => r.value.y)).size).toBe(1);
  expect(rows[0]!.value.y).toBeGreaterThan(rows[0]!.label.y);
  // Air between a label and its value, not two lines set flush.
  const gap = await section
    .locator("li")
    .first()
    .evaluate((li) => {
      const label = li.querySelector("span")!.getBoundingClientRect();
      return Math.round(li.querySelector("a")!.getBoundingClientRect().top - label.bottom);
    });
  expect(gap).toBeGreaterThanOrEqual(8);
});

test("the page does not overflow horizontally", async ({ page }) => {
  await expectNoHorizontalOverflow(page);
});

// Shivanshu, 2026-12-20: both tick boxes came out. An enquiry is answered as a
// step toward a contract the visitor asked for, as the privacy policy says, so
// it asks for no consent, and nothing here asks about marketing at all. What
// the details are for is said before the button instead.
test("asks for no tick, and says what the details are for before the button", async ({ page }) => {
  await expect(form(page).getByRole("checkbox")).toHaveCount(0);
  const notice = form(page).getByText(
    "We use your details to answer your enquiry and nothing else",
  );
  await expect(notice).toBeVisible();
  await expect(notice.getByRole("link", { name: /Privacy Policy/ })).toHaveAttribute(
    "href",
    "/privacy",
  );
  const button = page.getByRole("button", { name: "Send your message" });
  const [said, pressed] = [(await notice.boundingBox())!, (await button.boundingBox())!];
  expect(said.y + said.height).toBeLessThanOrEqual(pressed.y);
});

test("the interest starts with none chosen, and sending without one names it", async ({ page }) => {
  // A default logged every lead that skipped the field as that default
  // (checklist 86, critique 10).
  const interest = form(page).getByLabel("What are you looking for?");
  await expect(interest).toHaveValue("");
  await expect(interest.locator("option:checked")).toHaveText("Choose one");

  await form(page).getByLabel("Name").fill("Ravi");
  await form(page).getByLabel("Phone").fill("0543755150");
  await page.getByRole("button", { name: "Send your message" }).click();

  const message = "Choose what you are looking for so the right person calls you back.";
  await expect(page.locator("#interest-error")).toHaveText(message);
  await expect(form(page).getByRole("alert")).toContainText(message);
  await expect(interest).toBeFocused();
});

test("a failed attempt keeps the interest the visitor chose", async ({ page }) => {
  // React resets the form after its action, and a select returns to the option
  // it mounted with: without a fresh one, the choice would be lost and asked
  // for again on the next send.
  const interest = form(page).getByLabel("What are you looking for?");
  await interest.selectOption("Both");
  await form(page).getByLabel("Phone").fill("0543755150");
  await page.getByRole("button", { name: "Send your message" }).click();
  await expect(page.locator("#name-error")).toBeVisible();
  await expect(interest).toHaveValue("Both");
});

// Shivanshu, 2026-12-20: nothing said which of the fields can be left empty.
// Said in words, not by a colour or a star.
test("marks the two fields that can be left empty, and sends without them", async ({ page }) => {
  const labels = form(page).locator("label").filter({ hasText: "(optional)", visible: true });
  await expect(labels).toHaveText(["Email (optional)", "Message (optional)"]);
  await form(page).getByLabel("Name").fill("Aditya");
  await form(page).getByLabel("Phone").fill("0543755150");
  await form(page).getByLabel("What are you looking for?").selectOption("Smart home for my villa");
  await page.getByRole("button", { name: "Send your message" }).click();
  await expect(page.getByRole("status")).toBeVisible();
});

// Shivanshu, 2026-12-21: no community, the interest in its place beside the
// phone, and the third row all the message's.
test.describe("the fields and their order", () => {
  const ORDER = ["name", "email", "phone", "interest", "message"];

  for (const path of ["/contact", "/ar/contact"]) {
    test(`stand in two columns over a full-width message, or in one, at ${path}`, async ({
      page,
    }) => {
      for (const width of [320, 390, 767, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const boxes = await page.evaluate((order) => {
          const box = (el: Element) => {
            const { left, right, top, bottom } = el.getBoundingClientRect();
            return { left, right, top, bottom };
          };
          const fields = order.map((id) => document.getElementById(id)!.parentElement!);
          const grid = fields[0]!.parentElement!.parentElement!;
          return { grid: box(grid), fields: fields.map(box) };
        }, ORDER);
        const { grid } = boxes;
        const [name, email, phone, interest, message] = boxes.fields as [
          (typeof boxes.fields)[0],
          (typeof boxes.fields)[0],
          (typeof boxes.fields)[0],
          (typeof boxes.fields)[0],
          (typeof boxes.fields)[0],
        ];
        const spansRow = (box: typeof grid) =>
          Math.abs(box.left - grid.left) < 1 && Math.abs(box.right - grid.right) < 1;
        const at = `${path} at ${width}px`;

        expect(spansRow(message), `${at}: the message has its row`).toBe(true);
        if (width < 768) {
          expect(boxes.fields.every(spansRow), `${at}: one column`).toBe(true);
          const tops = boxes.fields.map((box) => box.top);
          expect(tops, `${at}: in order`).toEqual([...tops].sort((a, b) => a - b));
        } else {
          for (const [first, second] of [
            [name, email],
            [phone, interest],
          ] as const) {
            expect(Math.abs(first.bottom - second.bottom), `${at}: one row`).toBeLessThan(1);
            const inOrder = path.startsWith("/ar")
              ? second.right < first.left
              : first.right < second.left;
            expect(inOrder, `${at}: side by side, in reading order`).toBe(true);
          }
          expect(name.bottom, `${at}: the phone under the name`).toBeLessThan(phone.top);
          expect(phone.bottom, `${at}: the message under both`).toBeLessThan(message.top);
        }
      }
    });

    test(`take Tab in the order they are read at ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectHydrated(page);
      await page.locator("#name").focus();
      const walked = ["name"];
      for (let press = 1; press < ORDER.length; press += 1) {
        await page.keyboard.press("Tab");
        walked.push(await page.evaluate(() => document.activeElement!.id));
      }
      expect(walked).toEqual(ORDER);
    });

    test(`ask for no community at ${path}, which the site visit still does`, async ({ page }) => {
      const community = page.locator('[id*="community" i], [name*="community" i]');
      await page.goto(path);
      await expect(page.locator("#interest")).toHaveCount(1);
      await expect(community).toHaveCount(0);
      await page.goto(path.replace("contact", "visit"));
      await expect(page.locator('#community[name="community"]')).toHaveCount(1);
    });
  }
});

// A line at the foot of the form asked for a sentence and was one line high.
test("gives the message three lines, and takes a line break", async ({ page }) => {
  const message = form(page).getByLabel("Message");
  const { height, line } = await message.evaluate((el) => ({
    height: el.getBoundingClientRect().height,
    line: parseFloat(getComputedStyle(el).lineHeight),
  }));
  expect(height).toBeGreaterThanOrEqual(line * 3);
  await message.click();
  await page.keyboard.type("Four bedrooms");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Palm Jumeirah");
  await expect(message).toHaveValue("Four bedrooms\nPalm Jumeirah");
});

// Validation is server-only. The form once imported three plain constants
// from the Zod schema module, which shipped and ran all of Zod in the
// browser at load (src/lib/contact-fields.ts). Nothing the browser runs may
// contain it; Zod's class names survive minification as strings.
test.describe("the browser's share of the form", () => {
  for (const path of ["/contact", "/"]) {
    test(`${path} loads no Zod`, async ({ page }) => {
      const scripts: string[] = [];
      page.on("response", async (response) => {
        if (response.request().resourceType() === "script") scripts.push(response.url());
      });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(scripts.length).toBeGreaterThan(0);
      for (const url of scripts) {
        const body = await (await page.request.get(url)).text();
        expect({ url, zod: /ZodObject|ZodError|ZodString/.test(body) }).toEqual({
          url,
          zod: false,
        });
      }
    });
  }
});
