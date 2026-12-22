import { compile } from "sass";
import { join } from "node:path";

/**
 * The chat box's compiled stylesheet: jsdom applies none of it, so where it sits, how it
 * stands aside and what a keyboard sees are held here.
 */

const css = compile(join(__dirname, "../ChatBox.module.scss")).css.replace(/\s+/g, " ");

/** Every rule for exactly this selector, joined, wherever it is. */
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found = [...css.matchAll(new RegExp(`(?:^|[{};])\\s*${escaped} \\{([^{}]*)\\}`, "g"))];
  if (!found.length) throw new Error(`no rule for ${selector}`);
  return found.map((match) => match[1]).join(" ");
};

const block = (query: string) => {
  const start = css.indexOf(`@media (${query}) {`);
  if (start === -1) throw new Error(`no ${query} block`);
  return css.slice(start, css.indexOf("} }", start) + 3);
};

describe("ChatBox.module.scss", () => {
  test("is all in the components layer, its two openings only fading and rising", () => {
    // After the layer order every stylesheet opens with (_variables.scss).
    expect(css.trimStart()).toMatch(/^@layer [\w, -]+; @layer components \{/);
    expect(css.match(/@layer [\w-]+ \{/g)).toEqual(["@layer components {"]);
    expect(css).toMatch(/@keyframes chat-open \{ from \{ opacity: 0; translate: 0 8px; \} \}/);
    expect(css).toMatch(/@keyframes chat-fade \{ from \{ opacity: 0; \} \}/);
    expect(css).not.toContain("!important");
  });

  test("the launcher and WhatsApp's square sit one gap above back-to-top, at the inline end", () => {
    const corner = rule(".whatsapp, .launcher");
    expect(corner).toMatch(/inset-inline-end: 24px;/);
    expect(corner).toMatch(/var\(--scroll-top-block-size\) \+ 8px\);/);
    expect(block("min-width: 1024px")).toContain(
      "inset-block-end: calc(24px + var(--scroll-top-block-size) + 8px);",
    );
    expect(css).not.toMatch(/(?:^|[{;\s])(left|right|top|bottom):/);
  });

  // Hidden, not unmounted or undisplayed, so a half-typed message survives.
  test("stands aside for the hero, the visit form and the phone menu by fading, never by display", () => {
    for (const aside of [
      ":global(body):has([data-hero]) [data-shy] :is(.whatsapp, .launcher), [data-shy][inert] :is(.whatsapp, .launcher)",
      ":global(body):has(:global(header)[data-open]) .launcher",
    ]) {
      expect(rule(aside).trim()).toBe("visibility: hidden; opacity: 0; translate: 0 8px;");
    }
    expect(block("max-width: 1023px")).toContain("[data-open]) .launcher");
    expect(rule(".whatsapp, .launcher")).toMatch(
      /transition-property: opacity, translate, visibility;/,
    );
  });

  test("the box covers a phone's screen above everything, and from md is 448px in the corner", () => {
    const panel = rule(".panel");
    expect(panel).toMatch(/inset: 0;/);
    expect(panel).toMatch(/z-index: var\(--z-modal\);/);
    expect(block("min-width: 768px")).toContain("inline-size: min(128px * 3.5, 100vw - 48px);");
  });

  test("is square, as every surface on the site is, but the two round status marks", () => {
    const rounded = [...css.matchAll(/([^{};]+)\{[^}]*border-radius: ([^;]+);/g)]
      .filter(([, , radius]) => !/^(0|inherit)$/.test(radius!))
      .map(([, selector]) => selector!.trim());
    expect(rounded).toEqual([".unread", ".dot"]);
  });

  test("every control is 40px at least, past WCAG 2.5.8's 24px", () => {
    for (const button of [".send", ".icon"]) {
      expect(rule(button)).toMatch(/inline-size: 40px; block-size: 40px;/);
    }
    for (const field of [".field", ".option", ".input"]) {
      expect(rule(field)).toMatch(/min-block-size: 40px;/);
    }
  });

  test("a keyboard always sees where it is, the field by the box's edge going to ink", () => {
    expect(rule(".field:focus-visible")).toMatch(/outline: none;/);
    expect(rule(".box:focus-within")).toMatch(/border-color: #14110e;/);
    expect(rule(".icon:focus-visible")).toMatch(/outline: 2px solid; outline-color: #f8f5f0;/);
    expect(rule(".option:has(:focus-visible)")).toMatch(
      /outline: 2px solid; outline-color: var\(--color-border-focus\);/,
    );
    expect(rule(".input:focus-visible")).toMatch(/border-color: #14110e;/);
    // Forced colours replace both edges' colours: the transparent ring is what they draw.
    for (const focused of [".box:focus-within", ".input:focus-visible"])
      expect(rule(focused)).toMatch(/outline: 2px solid transparent;/);
  });

  test("shows the reply-by choice in the system's selected colours when forced colours take its fill", () => {
    expect(block("forced-colors: active")).toMatch(
      /\.option:has\(:checked\) \{ forced-color-adjust: none; background-color: SelectedItem; color: SelectedItemText; \}/,
    );
  });

  test("gives every filled control with no edge one when forced colours take the fill", () => {
    expect(css).toMatch(
      /@media \(forced-colors: active\) \{ \.whatsapp, \.launcher, \.send, \.move, \.primary, \.pill \{ border: 1px solid; \} \}/,
    );
  });

  test("says an error in ink, as the forms do, since the palette has no error hue", () => {
    expect(rule(".error")).toMatch(/(?:^|; )\s*color: var\(--color-text-primary\);/);
  });

  test("points a page card's arrow the way the page reads", () => {
    expect(rule(".arrow")).toMatch(/scale: var\(--inline-sign\) 1;/);
  });
});
