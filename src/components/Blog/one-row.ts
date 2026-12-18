/**
 * The narrowest card, in CSS px, that holds its tag, date and reading time on
 * one row, per language: Blog.module.scss's two container queries, 23rem and
 * 26rem (2026-12-18). The widest row an editor can publish with room for
 * Linux's and Windows's hinting; the stylesheet says how it was measured.
 */
export const ONE_ROW_MIN_PX = { en: 368, ar: 416 } as const;
