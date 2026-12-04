/**
 * The contact details live in Sanity (siteSettings.contact), and every page
 * reads them from there, so a published fact cannot say one thing on /contact
 * and another on /privacy.
 *
 * What stays here is what must work without Sanity: the link builder, and the
 * details the two error pages show. Those pages render when something has
 * failed, possibly the content itself, so they carry their own copy.
 * src/lib/__tests__/contact.test.ts holds it equal to the seed, and a change
 * of number in the Studio needs the same change here.
 *
 * The same number appears in three formats and they are not interchangeable:
 * `tel:` wants E.164 with no spaces, wa.me wants digits with no `+`, and the
 * visible copy wants it grouped.
 */

import { ui } from "../content/ui";
import type { Locale } from "./locale";

/**
 * A wa.me deep link, optionally pre-filled.
 *
 * encodeURIComponent, not URLSearchParams: the latter encodes spaces as `+`,
 * and WhatsApp renders those literally in the message box.
 */
export function whatsappLink(number: string, message?: string): string {
  const base = `https://wa.me/${number}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** The canonical host, also the structured data's (Schema/schema.ts). */
export const SITE_URL = "https://smarthaus.ae";

/**
 * The message a WhatsApp link without one of its own starts: the page it was
 * sent from, so whoever answers knows what the visitor was reading, and
 * WhatsApp shows the page's card under it. A link, not a topic, so no table
 * of page names to keep beside the pages.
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
