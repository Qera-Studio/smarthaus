/**
 * The contact details live in Sanity (siteSettings.contact), so every page says
 * the same. Here is what must work without Sanity: the link builder, and the
 * error pages' details, since those render when the content may have failed.
 * src/lib/__tests__/contact.test.ts holds them equal to the seed; a new number
 * in the Studio needs the same change here.
 *
 * One number, three formats: `tel:` wants E.164, wa.me digits with no `+`, the
 * visible copy grouped.
 */

import { ui } from "../content/ui";
import type { Locale } from "./locale";

/**
 * A wa.me deep link, optionally pre-filled. encodeURIComponent, not
 * URLSearchParams, whose `+` for a space WhatsApp shows literally.
 */
export function whatsappLink(number: string, message?: string): string {
  const base = `https://wa.me/${number}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** The canonical host, also the structured data's (Schema/schema.ts). */
export const SITE_URL = "https://smarthaus.ae";

/**
 * The message a WhatsApp link without its own starts: the page's address, so
 * whoever answers knows what the visitor was reading, and WhatsApp shows its card.
 */
export function pageMessage(path: string, locale: Locale = "en"): string {
  return ui(locale).pageMessage(`${SITE_URL}${path === "/" ? "" : path}`);
}

/** Said after every link that opens a new tab (WCAG technique G201). */
export const NEW_TAB = " (opens in a new tab)";

/** What the error pages show. Never read where Sanity can be. */
export const FALLBACK_CONTACT = {
  phoneE164: "+971543755150",
  phoneDisplay: "+971 54 375 5150",
  whatsapp: "971543755150",
  email: "hello@smarthaus.ae",
} as const;
