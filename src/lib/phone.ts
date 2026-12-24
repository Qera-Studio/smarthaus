/**
 * A UAE number as people write it (`+971 50 919 7968`, `0509197968`,
 * `971-50-919-7968`, `00971…`), canonicalised to E.164 so one number is one
 * record in the email and the confirmation. Free of Zod, so the site-visit form
 * checks a number in the browser by the server's own rule.
 */
export const normalisePhone = (value: string) =>
  value
    .replace(/[\s\-().]/g, "")
    // 00971… and 971… are both the international form written without the +.
    .replace(/^00/, "+")
    .replace(/^971/, "+971")
    // Local trunk prefix: 0 5x… is the same subscriber as +971 5x….
    .replace(/^0(?=5)/, "+971")
    // Bare 5x xxx xxxx: the form prints "+971" beside the input, so it invites this.
    .replace(/^(?=5\d{8}$)/, "+971");

/**
 * E.164, after normalisePhone. UAE mobiles only on purpose: the business installs
 * in the UAE, and a +44 number is far likelier a typo than a lead.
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
