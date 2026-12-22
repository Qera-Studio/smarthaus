import { compile } from "sass";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BANNER_FADE_MS } from "../../../lib/consent";

/**
 * The cookie card's finish (design review, 2026-12-12), on the compiled CSS:
 * jsdom applies none of it. The switches stay square, as every control is.
 */

const css = compile(join(__dirname, "../Consent.module.scss")).css.replace(/\s+/g, " ");

const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...css.matchAll(new RegExp(`(?:^|[{};])\\s*${escaped} \\{([^{}]*)\\}`, "g"))]
    .map((match) => match[1])
    .join(" ");
};

describe("Consent.module.scss", () => {
  test("the standalone card on /cookie-preferences casts no shadow", () => {
    expect(rule(".consent[data-standalone]")).toMatch(/box-shadow: none/);
  });

  // Shivanshu, 2026-12-20: "after 2-3s of landing on the website".
  test("the banner waits unseen in its own place, and fades in on ConsentShell's clock", () => {
    expect(rule(".consent[data-waiting]").trim()).toBe("opacity: 0;");
    const card = rule(".consent");
    const [, fade] = card.match(/--consent-fade: (\d+)ms/)!;
    expect(Number(fade)).toBe(BANNER_FADE_MS);
    const parts = (name: string) => card.match(new RegExp(`${name}: ([^;]+)`))![1]!.split(", ");
    expect(parts("transition-property")).toEqual(["inline-size", "opacity"]);
    expect(parts("transition-duration")).toEqual(["var(--duration-normal)", "var(--consent-fade)"]);
    // Hidden or unlaid, it became the largest paint and lost its room (2026-12-20).
    expect(css).not.toMatch(/\[data-waiting\][^{]*\{[^}]*(display|visibility|translate|transform)/);
  });

  // WCAG 2.4.11 (checklist 190): never hidden outright, which would drop its
  // buttons from the Tab order, nor on /cookie-preferences, whose panel is the page.
  test("on a short screen the banner stands aside for the keyboard, and stays reachable", () => {
    const [, query, selector, body] = css.match(
      /@media (not all and \(min-height: 32rem\)) \{ (:global\(:where[^{]*) \{([^}]*)\}/,
    )!;
    expect(query).toBe("not all and (min-height: 32rem)");
    expect(selector).toBe(
      ':global(:where(body:has(:focus-visible, [type="radio"]:focus))) .consent:not(:focus-within, [data-standalone])',
    );
    expect(body).toMatch(/opacity: 0;/);
    expect(body).toMatch(/pointer-events: none;/);
    expect(body).not.toMatch(/visibility|display/);
  });

  // Shivanshu, 2026-12-21. The decisions share one class, so one cannot be
  // sized without the other; e2e/consent.spec.ts measures the rows.
  test("on a phone the two decisions halve the first row and the third has its own", () => {
    const [, phone] = css.match(
      /@media \(max-width: 767px\) \{ (\.actions \{[\s\S]*?\} \.customise \{[^}]*\})/,
    )!;
    expect(phone).toMatch(/\.actions \{ flex-wrap: wrap; row-gap: 0; \}/);
    expect(phone).toMatch(/\.action \{ padding-inline: 4px; \}/);
    expect(phone).toMatch(/\.customise \{ flex-basis: 100%; \}/);
    expect(rule(".action")).toMatch(/flex: 1 1 0;/);
    expect(rule(".action")).toMatch(/min-block-size: var\(--size-touch-target\);/);
    expect(rule(".customise")).toMatch(/min-block-size: var\(--size-touch-target\);/);
    expect(readFileSync(join(__dirname, "../../../styles/_tokens.scss"), "utf8")).toMatch(
      /--size-touch-target: 44px;/,
    );
    // From md the three keep to one row.
    expect(rule(".actions")).toMatch(/flex-wrap: nowrap;/);
  });

  test("the card scrolls what its cap cuts off, and never sideways", () => {
    expect(rule(".consent")).toMatch(/overflow: hidden auto;/);
    expect(rule(".consent[data-standalone]")).toMatch(/overflow: visible;/);
  });

  test("a switch is a firm square frame with an empty knob when off", () => {
    expect(rule(".switch")).toMatch(/border-radius: 0/);
    expect(rule(".switch")).toMatch(/background-color: transparent/);
    const knob = rule(".switch::after");
    expect(knob).toMatch(/border-width: 1px/);
    expect(knob).toMatch(/background-color: transparent/);
  });

  test("a switch fills its knob when on", () => {
    expect(rule(".switch:checked::after")).toMatch(
      /background-color: var\(--color-bg-inverse-strong\)/,
    );
  });

  test("the always-on switch steps back without going grey", () => {
    expect(rule(".switch:disabled")).toMatch(/opacity: 0\.75/);
  });
});
