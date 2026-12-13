import { ui } from "../../content/ui";

/**
 * The makers in the hero's logo rail, in order: TIS and Fibaro, the two formal
 * partners (Shivanshu, 2026-11-30, which took eight others out), and LifeSmart,
 * back once it approved (Shivanshu, 2026-12-12). A maker is added only once
 * asked: AGENTS.md, claims audit. The rail shows the marks and says nothing
 * more about any of them.
 *
 * In code, not Sanity: a logo is a file in public/hero/brands/, so an editor
 * could only ever pick from this list. Sizes are in CSS pixels: each mark's
 * own height less 2px (Shivanshu, 2026-11-14), so no logo is scaled up to
 * match a wider one.
 */
export interface Brand {
  name: string;
  /** File name in public/hero/brands/. */
  logo: string;
  width: number;
  height: number;
}

export const BRANDS: readonly Brand[] = [
  // TIS and Fibaro are SVGs Shivanshu supplied (2026-12-13), traced from the
  // marks: TIS's red letters without its strapline, as the PNG it replaced
  // was; Fibaro's shades made a cut-out, so its letters' holes stay open
  // under the rail's one white.
  { name: "TIS", logo: "tis.svg", width: 71, height: 26 },
  { name: "Fibaro", logo: "fibaro.svg", width: 88, height: 22 },
  { name: "LifeSmart", logo: "lifesmart.svg", width: 113, height: 22 },
];

/** What a screen reader calls the rail, in English; the page reads its own language's (ui.brands). */
export const BRANDS_LABEL = ui("en").brands;

/**
 * How many times the list is laid end to end. One: the marks stand still,
 * centred, until there are makers enough to run (Shivanshu, 2026-12-12). The
 * drift is kept for that day: set this to DRIFT_RUNS and the stylesheet runs
 * the rail, since it moves the track only while the track holds copies.
 */
export const BRAND_RUNS = 1;

/**
 * The runs the drift needs. The rail moves by one run and shows what the
 * others cover, so all but one run must be wider than any screen: one is about
 * 490px, so seven, the fewest that cover 2,560px. The copies are bare images,
 * for the page's element budget (e2e/dom-budget.spec.ts). HomeHero.module.scss
 * moves the track by one run, a seventh: change both together.
 */
export const DRIFT_RUNS = 7;
