import { test, expect, type Locator } from "./fixtures";

/**
 * Forced colours @forced-colors: the OS replaces every author colour (Windows
 * High Contrast and its successors). Anything that shows state or shape by
 * background colour alone disappears. Launch-gate Security item and
 * Accessibility §4. Runs only in the forced-colors project.
 */

/**
 * The colour channels without alpha. Forced colours keeps an author's alpha,
 * so white at 45% and solid white are different strings and the same thing
 * to the eye on a white canvas: that is exactly how the knob used to vanish.
 */
const rgb = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).join(",");

const style = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate(
    (el, [prop, pseudoElement]) =>
      getComputedStyle(el, pseudoElement ?? null).getPropertyValue(prop!),
    [property, pseudo] as const,
  );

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

  // No ground and no stroke in colour (2026-12-19): the edge is transparent,
  // and forced colours draw it, so each button keeps a frame here.
  test("the hardware carousel's floating buttons keep an edge", async ({ page }) => {
    await page.goto("/");
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    for (const name of ["Previous component", "Next component", "Pause automatic advance"]) {
      const button = page.getByRole("button", { name });
      expect(await style(button, "border-top-style")).toBe("solid");
      expect(await style(button, "border-top-width")).toBe("1px");
      expect(rgb(await style(button, "border-top-color"))).not.toBe(rgb(canvas));
    }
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
    // A transparent border is drawn under forced colours, and the bar's box
    // keeps its full width while the capsule shrinks inside it (Nav.module.scss,
    // "The shrink, without layout"). So the box carries no border here, and
    // the frame's two halves, which slide in with the capsule, are the outline.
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

  test("form fields keep their underline", async ({ page }) => {
    await page.goto("/contact");
    const control = page.locator("main").getByLabel("Name").locator("..");
    expect(await style(control, "border-bottom-style")).toBe("solid");
    expect(await style(control, "border-bottom-width")).toBe("1px");
  });
});
