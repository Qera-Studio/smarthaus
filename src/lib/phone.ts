/**
 * A UAE number, written the way people actually write it: `+971 54 375 5150`,
 * `0543755150`, `971-54-375-5150`, `00971…`. Free of Zod, so the site-visit
 * form can check a number in the browser by the server's own rule.
 *
 * Canonicalises to E.164 rather than merely stripping punctuation. The value
 * that survives here is what gets logged, what a future Resend email carries,
 * and what the confirmation reads back to the visitor — so `0543755150` and
 * `+971 54 375 5150` must not become two different records of one number.
 */
export const normalisePhone = (value: string) =>
  value
    .replace(/[\s\-().]/g, "")
    // 00971… and 971… are both the international form written without the +.
    .replace(/^00/, "+")
    .replace(/^971/, "+971")
    // Local trunk prefix: 0 5x… is the same subscriber as +971 5x….
    .replace(/^0(?=5)/, "+971")
    // Bare subscriber number: 5x xxx xxxx, no trunk zero and no country code.
    // The form prints "+971" beside the input, so this is the form the UI
    // itself invites — rejecting it made the visible prefix a trap.
    .replace(/^(?=5\d{8}$)/, "+971");

/**
 * E.164 only, because normalisePhone has already converted the local form.
 * Deliberately not a general matcher: this business installs in the UAE, and a
 * +44 number in the field is far more likely a typo than a real lead.
 */
export const UAE_PHONE = /^\+9715\d{8}$/;

/**
 * A local mobile number in the groups it is read in, as it is typed:
 * `50 123 4567`, or `050 123 4567`. Anything else is left as it is, the
 * international form and a number still too short to tell among them.
 */
export function formatPhone(value: string): string {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^0?5\d*$/.test(digits)) return value;
  const head = digits.startsWith("0") ? 3 : 2;
  return [digits.slice(0, head), digits.slice(head, head + 3), digits.slice(head + 3)]
    .filter(Boolean)
    .join(" ");
}

/** A number as it is read back: `+971 50 123 4567`, or as typed if it is not one. */
export function displayPhone(value: string): string {
  const number = normalisePhone(value);
  return UAE_PHONE.test(number) ? `+971 ${formatPhone(number.slice(4))}` : value.trim();
}
