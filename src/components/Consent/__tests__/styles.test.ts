import { compile } from "sass";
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
    // Hidden or unlaid, it would be the page's largest paint as it arrived and
    // its room would not be kept (both measured, 2026-12-20).
    expect(css).not.toMatch(/\[data-waiting\][^{]*\{[^}]*(display|visibility|translate|transform)/);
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
