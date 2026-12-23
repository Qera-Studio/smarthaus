import { contrast } from "./checks";
import { test, expect, type Locator } from "./fixtures";

// Forced colours replace every author colour, so state or shape shown by background alone
// disappears (Accessibility §4). Runs only in the forced-colors project.

// Without alpha, which forced colours keeps: white at 45% on white is how the knob used to vanish.
const rgb = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).join(",");

const style = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate(
    (el, [prop, pseudoElement]) =>
      getComputedStyle(el, pseudoElement ?? null).getPropertyValue(prop!),
    [property, pseudo] as const,
  );

/** The ink against the first ground that is painted behind it: 4.5:1. */
async function expectReadable(locator: Locator) {
  const [ink, ground] = await locator.evaluate((el) => {
    let at: Element | null = el;
    const painted = (box: Element) => getComputedStyle(box).backgroundColor;
    while (at && /^rgba\(.*, 0\)$|transparent/.test(painted(at))) at = at.parentElement;
    return [getComputedStyle(el).color, painted(at ?? document.documentElement)];
  });
  const channels = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  expect(contrast(channels(ink!), channels(ground!)), `${ink} on ${ground}`).toBeGreaterThan(4.5);
}

test.describe("forced colours @forced-colors", () => {
  test("the contact page's location card keeps its edge when its ground goes", async ({ page }) => {
    // Checklist 149: the dark ground is dropped, so the card would be a
    // paragraph floating beside the picture without the outline drawn here.
    await page.goto("/contact");
    const card = page.locator("section[aria-labelledby='location'] [data-ground='dark']");
    expect(await style(card, "outline-style")).toBe("solid");
    expect(await style(card, "outline-width")).toBe("1px");
    expect(rgb(await style(card, "outline-color"))).toBe(rgb(await style(card, "color")));
  });

  test("the consent switch's knob looks different on and off", async ({ page }) => {
    await page.goto("/cookie-preferences");
    const analytics = page.getByRole("switch", { name: "Analytics" });
    await expect(analytics).not.toBeChecked();
    const off = await style(analytics, "background-color", "::after");
    await analytics.check();
    // The knob transitions its colour, so wait for it to arrive.
    await expect.poll(() => style(analytics, "background-color", "::after")).not.toBe(off);
    const on = await style(analytics, "background-color", "::after");
    // Compared by channel, not string: see rgb() above. Different from each
    // other, and neither the canvas colour, which would make it invisible.
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(rgb(off)).not.toBe(rgb(on));
    expect(rgb(off)).not.toBe(rgb(canvas));
    expect(rgb(on)).not.toBe(rgb(canvas));
  });

  test("the switch's frame changes colour when it is on", async ({ page }) => {
    await page.goto("/cookie-preferences");
    const analytics = page.getByRole("switch", { name: "Analytics" });
    const off = await style(analytics, "border-top-color");
    await analytics.check();
    await expect.poll(() => style(analytics, "border-top-color")).not.toBe(off);
  });

  test("a button keeps a visible edge, since its background is replaced", async ({ page }) => {
    await page.goto("/");
    const cta = page.locator("main").getByRole("link", { name: "Compare the packages" });
    expect(await style(cta, "border-top-style")).toBe("solid");
    expect(await style(cta, "border-top-width")).toBe("1px");
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(rgb(await style(cta, "border-top-color"))).not.toBe(rgb(canvas));
  });

  // A line over each is all that parts the rows.
  test("the hardware's rows keep their lines", async ({ page }) => {
    await page.goto("/");
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const rows = page.locator("section:has(#hardware) details");
    for (const row of await rows.all()) {
      expect(await style(row, "border-top-style")).toBe("solid");
      expect(await style(row, "border-top-width")).toBe("1px");
      expect(rgb(await style(row, "border-top-color"))).not.toBe(rgb(canvas));
    }
    await expectReadable(rows.nth(1).locator("h3"));
  });

  test("keyboard focus still draws a ring", async ({ page }) => {
    await page.goto("/cookie-preferences");
    const analytics = page.getByRole("switch", { name: "Analytics" });
    await analytics.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(analytics).toBeFocused();
    expect(await style(analytics, "outline-style")).toBe("solid");
    expect(parseFloat(await style(analytics, "outline-width"))).toBeGreaterThanOrEqual(2);
  });

  test("the shrunk bar is outlined at the capsule, not across the page", async ({ page }) => {
    // A transparent border is drawn here, and the bar's box keeps its width as the capsule shrinks
    // (Nav.module.scss), so the frame's two sliding halves are the outline.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/about");
    await page.evaluate(() => window.scrollTo(0, 400));
    const header = page.locator("header");
    await expect(header).toHaveAttribute("data-stuck", "true");
    expect(await style(header, "border-top-width")).toBe("0px");
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    for (const half of await header.locator("[data-nav-frame]").all()) {
      expect(await style(half, "border-top-width")).toBe("1px");
      expect(rgb(await style(half, "border-top-color"))).not.toBe(rgb(canvas));
    }
    // And they have moved in from the bar's ends, to the capsule's.
    await expect
      .poll(async () => {
        const [bar, start] = [
          await header.boundingBox(),
          await header.locator('[data-nav-frame="start"]').boundingBox(),
        ];
        return start!.x - bar!.x;
      })
      .toBeGreaterThan(100);
  });

  // Drawn as backgrounds, which forced colours paint as the canvas: the ticks
  // in the cards and the table, and the table's "not included" rule.
  test("the packages' ticks and rules keep the ink of their line", async ({ page }) => {
    await page.goto("/packages");
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const marks = await page.locator("main").evaluate((main) =>
      Array.from(main.querySelectorAll("*"))
        .filter(
          (el) =>
            getComputedStyle(el, "::before").maskImage.includes("l3.5 3.5 7.5-8") ||
            el.getAttribute("data-value") === "no",
        )
        .map((el) => [
          getComputedStyle(el, "::before").backgroundColor,
          getComputedStyle(el).color,
        ]),
    );
    expect(marks.length).toBeGreaterThan(20);
    for (const [mark, ink] of marks) {
      expect(rgb(mark!)).toBe(rgb(ink!));
      expect(rgb(mark!)).not.toBe(rgb(canvas));
    }
  });

  // Both show focus by colour alone, which forced colours replace: the
  // transparent ring on the box is the one they draw.
  test("a form field shows its focus by a ring", async ({ page }) => {
    await page.goto("/contact");
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const name = page.locator("main").getByLabel("Name");
    // The newsletter's field, opened as it will be: disabled, it takes no focus.
    const email = page.locator("footer").getByLabel("Email address");
    await email.evaluate((el) => el.removeAttribute("disabled"));
    for (const field of [name, email]) {
      await field.focus();
      const box = field.locator("..");
      expect(await style(box, "outline-style")).toBe("solid");
      expect(parseFloat(await style(box, "outline-width"))).toBeGreaterThanOrEqual(2);
      expect(rgb(await style(box, "outline-color"))).not.toBe(rgb(canvas));
    }
  });

  // Filled with no edge, so with the fill gone each was only its words.
  test("the newsletter's button and Back to top keep an edge", async ({ page }) => {
    await page.goto("/about");
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    for (const control of [
      page.locator("footer").getByRole("button", { name: "Submit" }),
      page.locator("button[aria-label='Back to top']"),
    ]) {
      expect(await style(control, "border-top-style")).toBe("solid");
      expect(await style(control, "border-top-width")).toBe("1px");
      expect(rgb(await style(control, "border-top-color"))).not.toBe(rgb(canvas));
    }
  });

  // Drawn as backgrounds, which forced colours paint as the canvas: each icon
  // takes the system ink of the control it sits in instead.
  test("the articles' icons keep their system ink", async ({ page }) => {
    const ink = (keyword: string) =>
      page.evaluate((name) => {
        const probe = document.createElement("span");
        probe.style.color = name;
        document.body.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      }, keyword);
    await page.goto("/blog");
    const main = page.locator("main");
    const article = await main.locator("a[href^='/blog/']").first().getAttribute("href");
    const icons: [string, Locator, string | undefined, string][] = [
      [
        "search",
        main.getByRole("button", { name: "Search" }).locator("span"),
        undefined,
        "ButtonText",
      ],
      ["tag filter", main.getByLabel("Filter by tag").locator(".."), "::after", "FieldText"],
    ];
    for (const [name, icon, pseudo, system] of icons) {
      expect(rgb(await style(icon, "background-color", pseudo)), name).toBe(rgb(await ink(system)));
      expect(rgb(await style(icon, "background-color", pseudo)), name).not.toBe(
        rgb(await ink("Canvas")),
      );
    }
    await page.goto(article!);
    const back = main.getByRole("link", { name: "Back" }).locator("span[aria-hidden='true']");
    expect(rgb(await style(back, "background-color"))).toBe(rgb(await ink("CanvasText")));
    expect(rgb(await style(back, "background-color"))).not.toBe(rgb(await ink("Canvas")));
  });

  // Forced colours drop the text-shadow that carries the incoming copy, so a
  // roll would slide the words out and show nothing: they stay put.
  test("a rolling link's words stay put under a pointer", async ({ page }) => {
    await page.goto("/blog");
    const link = page.locator("header").getByRole("link", { name: "Packages" });
    await link.hover();
    const char = link.locator("[aria-hidden='true'] > span").first();
    // To where the hover is taking it, not part of the way there.
    await char.evaluate((el) => el.getAnimations().forEach((animation) => animation.finish()));
    expect(await style(char, "transform")).toBe("none");
  });

  test("form fields keep their underline", async ({ page }) => {
    await page.goto("/contact");
    const control = page.locator("main").getByLabel("Name").locator("..");
    expect(await style(control, "border-bottom-style")).toBe("solid");
    expect(await style(control, "border-bottom-width")).toBe("1px");
  });

  // Checklist 40. Every choice there is a tile told apart by its ground, which
  // the system takes away, and the system's own ground may be black.
  for (const colorScheme of ["light", "dark"] as const)
    test(`the site visit form shows which choice is made, on a ${colorScheme} ground`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto("/visit");
      const card = page.locator("main form");
      await page.getByLabel("Name").fill("Amal");
      await page.getByLabel("Phone").fill("0501234567");
      await card.getByRole("button", { name: "Next", exact: true }).click();
      const tile = (value: string) => card.locator(`label:has([value="${value}"])`);
      const [picked, other] = [tile("Dubai"), tile("Sharjah")];
      await expect(picked.locator("input")).toBeChecked();
      const [on, off] = [
        rgb(await style(picked, "background-color")),
        rgb(await style(other, "background-color")),
      ];
      expect(on).not.toBe(off);
      expect(await style(other, "border-top-style")).toBe("solid");

      // And every word and drawing in the card stands out from what is under it.
      for (const el of [picked, other, card.getByRole("heading", { level: 2 })])
        await expectReadable(el);
      await card.getByRole("button", { name: "Palm Jumeirah" }).click();
      await page.locator("#unit").fill("Villa 24");
      await page.locator("#street").fill("Golf Place");
      await card.getByRole("button", { name: "Next", exact: true }).click();
      for (const el of [tile("Villa"), tile("Not sure yet"), card.getByText("Renovation")])
        await expectReadable(el);
    });
});
