/**
 * The links content may hold: https, mailto, tel, or a path on this site. Not
 * http, javascript: or data:, and not // or /\, which a browser reads as
 * another host. The Studio refuses anything else at publish (`url()` in
 * src/sanity/schema/primitives.ts), and localize() throws on it, so a stored
 * one never reaches a page: the page fails to build and the last good one stays.
 */
export const isSafeHref = (href: string): boolean =>
  /^(?:https:\/\/|mailto:|tel:|\/(?![/\\]))/i.test(href);

/** The fields that hold a link, by name: href, and any name ending Href or Url. */
export const LINK_FIELD = /^href$|Href$|Url$/;
