import { ui } from "../../content/ui";

/**
 * The makers in the hero's logo rail, in order: TIS and Fibaro, the two formal
 * partners (Shivanshu, 2026-11-30, which took eight others out), LifeSmart,
 * back once it approved (Shivanshu, 2026-12-12), and Aqara, back on
 * 2026-12-14 (Shivanshu). A maker is added only once
 * asked: docs/project-guide.md, claims audit. The rail shows the marks and says nothing
 * more about any of them.
 *
 * In code, not Sanity: a logo is a file in public/hero/brands/, so an editor
 * could only ever pick from this list. Sizes are in CSS pixels: each mark's
 * own height less 6px (Shivanshu, 2026-12-14: 4px smaller than the 2px of
 * 2026-11-14), so no logo is scaled up to match a wider one.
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
  { name: "TIS", logo: "tis.svg", width: 60, height: 22 },
  { name: "Fibaro", logo: "fibaro.svg", width: 72, height: 18 },
  { name: "LifeSmart", logo: "lifesmart.svg", width: 92, height: 18 },
  // Aqara's mark as it was before 2026-11-30, from git history.
  { name: "Aqara", logo: "aqara.svg", width: 59, height: 17 },
];

/** What a screen reader calls the rail, in English; the page reads its own language's (ui.brands). */
export const BRANDS_LABEL = ui("en").brands;

/**
 * The runs the drift needs. The rail moves by one run and shows what the
 * others cover, so all but one run must be wider than any screen: one is about
 * 600px at the smaller marks, so six, the fewest that cover 2,560px. The copies are bare
 * images, for the page's element budget (e2e/dom-budget.spec.ts).
 * HomeHero.module.scss moves the track by one run, a sixth: change both
 * together.
 */
export const DRIFT_RUNS = 6;

/**
 * How many times the list is laid end to end: DRIFT_RUNS, so the rail drifts
 * again with four makers (Shivanshu, 2026-12-14; it stood still with three,
 * from 2026-12-12). The stylesheet runs the rail only while its track holds
 * copies; set this to 1 and the marks stand still, centred.
 */
export const BRAND_RUNS = DRIFT_RUNS;
