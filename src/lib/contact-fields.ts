/**
 * The forms' plain constants, kept apart from ./contact-schema so the client
 * forms never import Zod: it cost the form pages 0.5 to 1s of script on a
 * mid-range phone, and validation is server-only. e2e/contact.spec.ts asserts
 * no Zod reaches the browser.
 */

/** Verbatim from the brief. The value IS the label — there is no code to map. */
export const INTERESTS = [
  "Smart home for my villa",
  "Cameras and security",
  "Both",
  "I'm a designer or project manager",
  "Something else",
] as const;

/**
 * Length caps (Security System §4: bound every input). The form sets the same
 * numbers as `maxLength`; the server check is for requests not from the form.
 * maxLength counts UTF-16 units and Zod code points, so the browser is always
 * the stricter and the server never refuses what the field allowed.
 */
export const MAX_LENGTH = {
  name: 120,
  phone: 32,
  email: 254,
  community: 120,
  message: 2000,
} as const;

/**
 * The honeypot's field name, on every form. Meaningless to autofill, which
 * ignores autocomplete="off" and would fill a hidden trap, throwing a real
 * enquiry away; and no "honey" or "hp" for a bot to read.
 */
export const HONEYPOT_FIELD = "extra";

/** The page's language, sent with each form; the server believes only one of LOCALES. */
export const LOCALE_FIELD = "locale";
