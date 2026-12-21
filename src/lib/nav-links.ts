/**
 * The primary nav's links, in code rather than Sanity because the scrolled
 * capsule is measured by hand around their widths. e2e/coming-soon.spec.ts
 * fails if a link has no page behind it.
 */

export type NavLink = {
  readonly href: string;
  readonly label: string;
};

/**
 * Packages second, the question after what we install; Contact last, beside the
 * visit button (Shivanshu, 2026-12-21). Adding or renaming a link means
 * re-measuring --nav-links-half in Nav.module.scss.
 */
export const NAV_LINKS: readonly NavLink[] = [
  { href: "/solutions", label: "Solutions" },
  { href: "/packages", label: "Packages" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
] as const;

/**
 * Whether a nav link points at the page being viewed, for aria-current
 * (Accessibility System §8, WCAG 2.4.8 Location, adopted at AAA). A section link
 * stays current on its sub-pages; home only on home. A trailing slash, a query
 * or a hash never changes the answer.
 */
export function isCurrentPath(pathname: string, href: string): boolean {
  const path = pathname.split(/[?#]/)[0]!.replace(/\/+$/, "") || "/";
  const target = href.split(/[?#]/)[0]!.replace(/\/+$/, "") || "/";
  if (target === "/") return path === "/";
  return path === target || path.startsWith(`${target}/`);
}
