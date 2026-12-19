import { installDefaultPolicy } from "./lib/trusted-types";

// Next runs this on every page before it hydrates (src/lib/trusted-types.ts).
installDefaultPolicy();

/**
 * Marks <html> as the router starts for another page, so that page's content
 * fades in as it arrives (globals.scss, "The page fade"; Shivanshu,
 * 2026-12-19). Never on a first load, which the router does not start. Back
 * and forward arrive at once: the visitor has seen that page, and on a phone
 * the swipe has already shown it.
 */
export function onRouterTransitionStart(_url: string, type: "push" | "replace" | "traverse") {
  document.documentElement.toggleAttribute("data-page-fade", type !== "traverse");
}
