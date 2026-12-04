import type { PROCESS_DRAWINGS } from "../components/Solution/SolutionPage";
import type { HARDWARE_ICONS } from "../sanity/schema/home-page";
import type { ABOUT_ICONS } from "../sanity/schema/pages";

type CodePicture =
  | (typeof ABOUT_ICONS)[number]
  | (typeof HARDWARE_ICONS)[number]
  | (typeof PROCESS_DRAWINGS)[number];

/**
 * What each picture kept in code shows, as its alt text: no picture on the
 * site is decoration (Shivanshu, 2026-12-03). The Studio picks icons from
 * these files by name, so their words live here, beside the lists, and
 * TypeScript fails when a file joins a list without them.
 */
const ALT: Record<CodePicture, string> = {
  "boundary.svg": "A floor plan with its outline marked",
  "visit.svg": "A shop front under a magnifying glass",
  "existing.svg": "A hammer crossed with a spanner",
  "people.svg": "A person beside lines of text",
  "document.svg": "A page of a document",
  "aftercare.svg": "A house with a plus sign inside it",
  "ac.svg": "An air conditioner blowing air",
  "cctv.svg": "A security camera on a wall bracket",
  "curtains.svg": "A pair of curtains on a rail",
  "garageDoor.svg": "A garage with its door closed",
  "lighting.svg": "A wall light shining downward",
  "smartLock.svg": "A door lock with a keypad",
  "smartScreen.svg": "A control screen on a wall",
  "tv.svg": "A television on a stand",
  "01-inspect.svg":
    "Line drawing of a house on its plot, its rooms measured and marked, with a floor plan lifted above it",
  "02-install.svg":
    "Line drawing of a house opened up, its upper floors lifted to show wiring run through the walls below",
  "03-maintain.svg": "Line drawing of a finished house inside a ring, with a check mark above it",
};

/** A code-held picture's alt. Throws on a file with none, so the build fails rather than ship one. */
export function altFor(file: string): string {
  const alt = Object.hasOwn(ALT, file) ? (ALT as Record<string, string>)[file] : undefined;
  if (!alt) throw new Error(`No alt text for "${file}": add it to src/lib/picture-alt.ts`);
  return alt;
}
