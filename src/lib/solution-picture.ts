import type { Picture } from "../sanity/localize";

/**
 * A solution's picture, as its page draws it: half the screen from lg, all of
 * it below. The Solutions menu warms the same file on hover with these props
 * (SolutionsMenu.tsx), so the opening finds it already loaded.
 */
export const SOLUTION_PICTURE_SIZES = "(min-width: 64rem) 50vw, 100vw";

/** The view-transition name the menu's picture and the page's share. */
export const SOLUTION_PICTURE_NAME = "solution-picture";
/** The title and its line, which arrive once the picture has. */
export const SOLUTION_COPY_NAME = "solution-copy";

/** Described by its own alt, from the Solutions menu item in Sanity. */
export function solutionPictureProps(picture: Picture) {
  return {
    src: picture.src,
    width: picture.width,
    height: picture.height,
    alt: picture.alt,
    sizes: SOLUTION_PICTURE_SIZES,
  };
}
