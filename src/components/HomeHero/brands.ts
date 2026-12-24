import { ui } from "../../content/ui";

/**
 * The makers in the hero's rail, in order (Shivanshu, 2026-12-14; BroadLink
 * last, 2026-12-24). A maker is
 * added only once asked (docs/project-guide.md, claims audit); the rail shows
 * the marks and says nothing more about them.
 *
 * In code, not Sanity: a logo is a file in public/hero/brands/. Sizes are in
 * CSS px, each mark's own height less 6px, so none is scaled up.
 */
export interface Brand {
  name: string;
  /** File name in public/hero/brands/. */
  logo: string;
  width: number;
  height: number;
}

export const BRANDS: readonly Brand[] = [
  // Fibaro's shades are a cut-out, so its holes stay open in the rail's one white.
  { name: "TIS", logo: "tis.svg", width: 60, height: 22 },
  { name: "Fibaro", logo: "fibaro.svg", width: 72, height: 18 },
  { name: "LifeSmart", logo: "lifesmart.svg", width: 92, height: 18 },
  { name: "Aqara", logo: "aqara.svg", width: 59, height: 17 },
  // Its arc of dots stands over the word, so it is drawn taller for its letters to match.
  { name: "BroadLink", logo: "broadlink.svg", width: 87, height: 22 },
];

/** What a screen reader calls the rail, in English; the page reads its own language's (ui.brands). */
export const BRANDS_LABEL = ui("en").brands;

/**
 * The runs the drift needs: all but one must outspan any screen (a run is about
 * 770px, so five cover 2,560px). The copies are bare images, for the element
 * budget. HomeHero.module.scss moves the track by a fifth: change both together.
 */
export const DRIFT_RUNS = 5;

/** How many times the list is laid end to end. 1 stands the marks still, centred. */
export const BRAND_RUNS = DRIFT_RUNS;
