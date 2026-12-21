import { noteOpening } from "./lib/solution-picture";
import { installDefaultPolicy } from "./lib/trusted-types";

// Next runs this on every page before it hydrates (src/lib/trusted-types.ts).
installDefaultPolicy();

/**
 * Marks <html> as the router starts for another page, so its content fades in
 * (globals.scss, "The page fade"); a first load never starts the router. Back
 * and forward arrive at once: on a phone the swipe has already shown the page.
 * Also tells solution-picture.ts which picture opened the page.
 */
export function onRouterTransitionStart(url: string, type: "push" | "replace" | "traverse") {
  document.documentElement.toggleAttribute("data-page-fade", type !== "traverse");
  noteOpening(url, type);
}
