import { ui } from "../../content/ui";

/**
 * The makers in the hero's logo rail, in the order they run: TIS and Fibaro
 * only, the two formal partners (Shivanshu, 2026-11-30, which took the other
 * eight out). A maker is added only once asked: AGENTS.md, claims audit. The
 * rail shows the marks and says nothing more about either.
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
  // ponytail: the two PNGs are 1152px wide (15KB and 44KB) for a 70px mark;
  // swap for SVGs when the makers' vector files are to hand.
  { name: "TIS", logo: "tis.png", width: 67, height: 26 },
  { name: "Fibaro", logo: "fibaro.png", width: 70, height: 22 },
];

/** What a screen reader calls the rail, in English; the page reads its own language's (ui.brands). */
export const BRANDS_LABEL = ui("en").brands;

/**
 * How many times the list is laid end to end. The rail moves by one run and
 * shows what the others cover, so all but one run must be wider than any
 * screen: one is about 300px, so ten, the fewest that cover 2,560px. The
 * copies are bare images, for the page's element budget (e2e/dom-budget.spec.ts).
 * HomeHero.module.scss moves the track by one run, a tenth: change both together.
 */
export const BRAND_RUNS = 10;
