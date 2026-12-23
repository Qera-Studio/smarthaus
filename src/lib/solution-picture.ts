import type { Picture } from "../sanity/localize";

/**
 * A solution's picture as its page draws it: half the screen from lg, all of it
 * below. solution-opening.ts warms the same file with these props.
 */
export const SOLUTION_PICTURE_SIZES = "(min-width: 64rem) 50vw, 100vw";

/** The view-transition name the menu's picture and the page's share. */
export const SOLUTION_PICTURE_NAME = "solution-picture";
/** The title and its line, which arrive once the picture has. */
export const SOLUTION_COPY_NAME = "solution-copy";

/** Described by its own alt, from Sanity. */
export function solutionPictureProps(picture: Picture) {
  return {
    src: picture.src,
    width: picture.width,
    height: picture.height,
    alt: picture.alt,
    sizes: SOLUTION_PICTURE_SIZES,
  };
}

/**
 * The picture each page was last opened with, by its address, when not the
 * menu's (Shivanshu, 2026-12-21: whichever picture opens a page stays its own).
 * In memory, never in the address, so a full load, a shared link and search
 * have the menu's.
 */
const opened = new Map<string, Picture>();
let pressed: { path: string; picture: Picture } | null = null;

/** The page's own picture gives way to this one, once it is opened with it. */
export const openedWith = (path: string) => opened.get(path);

/** A picture has been pressed, and the router is about to start for its page. */
export function pressPicture(path: string, picture: Picture) {
  pressed = { path, picture };
}

/**
 * As the router starts for another page (instrumentation-client.ts): a page
 * reached any other way has its own picture again. Back, forward and a link to
 * the page already open leave it as it was.
 */
export function noteOpening(url: string, type: "push" | "replace" | "traverse") {
  const { pathname } = new URL(url, window.location.href);
  const press = pressed;
  pressed = null;
  if (type === "traverse" || pathname === window.location.pathname) return;
  if (press?.path === pathname) opened.set(pathname, press.picture);
  else opened.delete(pathname);
}
