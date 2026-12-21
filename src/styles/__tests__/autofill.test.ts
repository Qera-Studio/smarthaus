import { compile } from "sass";
import { join } from "node:path";

/**
 * A field the browser fills in keeps the page's colours by two rules, one for
 * each name of the state. The minifier joins two neighbouring rules that say
 * the same into one, and the prefixed name is lost: a browser that knows only
 * that one would paint its own blue over the field again (2026-12-21).
 */

const css = compile(join(process.cwd(), "src/app/[lang]/contact/page.module.scss")).css;
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selector: selector!.trim(),
  body: body!.replace(/\s+/g, " ").trim(),
}));
const at = (state: string) => rules.findIndex(({ selector }) => selector.endsWith(state));

describe("a field the browser fills in", () => {
  it.each([":autofill", ":-webkit-autofill"])("keeps the page's colours under %s", (state) => {
    const { selector, body } = rules[at(state)]!;
    for (const field of [".input", ".message", ".select"]) {
      expect(selector).toContain(`${field}${state}`);
    }
    expect(body).toMatch(/box-shadow: inset 0 0 0 1000px var\(--field-ground/);
    expect(body).toContain("-webkit-text-fill-color: var(--color-text-primary)");
    expect(body).toContain("caret-color: var(--color-text-primary)");
  });

  it("says the same under both names, and never in two rules side by side", () => {
    const [plain, prefixed] = [at(":autofill"), at(":-webkit-autofill")];
    expect(rules[prefixed]!.body).toBe(rules[plain]!.body);
    expect(Math.abs(prefixed - plain)).toBeGreaterThan(1);
  });
});
