/**
 * The narrowest card, in CSS px, that holds its tag, date, reading time and
 * arrow on one row, per language: Blog.module.scss's container queries at
 * 23rem and 26rem (2026-12-18). The widest row an editor can publish with room for
 * Linux's and Windows's hinting; the stylesheet says how it was measured.
 */
export const ONE_ROW_MIN_PX = { en: 368, ar: 416 } as const;

/**
 * From this the three share a row and the arrow is under them, in either
 * language: the query at 18rem (2026-12-21). Not a promise that any three fit:
 * a row too long for its card breaks before the reading time.
 */
export const THREE_MIN_PX = 288;
