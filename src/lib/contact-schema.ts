import { z } from "zod";
import { ui, type Ui } from "../content/ui";
import { HONEYPOT_FIELD, INTERESTS, MAX_LENGTH } from "./contact-fields";
import { LOCALES, type Locale } from "./locale";

// Re-exported so the server side reads the whole contract from one place.
// The browser imports ./contact-fields directly and never loads Zod.
export { HONEYPOT_FIELD, INTERESTS, MAX_LENGTH };

/**
 * The enquiry form's contract. The server is the only validator that matters —
 * the browser's own constraint validation is a convenience, not a boundary.
 *
 * Error strings live here rather than in the component so the message a field
 * shows and the message the server produced cannot drift apart.
 */

/**
 * A UAE number, written the way people actually write it: `+971 54 375 5150`,
 * `0543755150`, `971-54-375-5150`, `00971…`.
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
 * Control and direction characters a name never needs (Compliance C5,
 * 2026-12-14): they reached the lead email's subject as typed, where a
 * right-to-left override can make the subject read as something it is not.
 * \p{Cc} is U+0000-001F and U+007F-009F. ZWNJ and ZWJ (U+200C, U+200D) stay:
 * Persian and Urdu names need them to join and part their letters.
 */
export const NAME_STRIP = /[\p{Cc}\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/gu;

/**
 * The schemas in one language: the messages a visitor reads are the page's
 * (2.1.0). Built once per language, as the module loads.
 */
function build(e: Ui["formErrors"]) {
  // Stripped first, so the trim, the missing check and the cap all see the name as kept.
  const name = z
    .string()
    .overwrite((value) => value.replace(NAME_STRIP, ""))
    .trim()
    .min(1, { message: e.nameMissing })
    .max(MAX_LENGTH.name, { message: e.nameLong(MAX_LENGTH.name) });

  const phone = z
    .string()
    .trim()
    .min(1, { message: e.phoneMissing })
    .max(MAX_LENGTH.phone, { message: e.phoneInvalid })
    .transform(normalisePhone)
    .refine((value) => UAE_PHONE.test(value), {
      message: e.phoneInvalid,
    });

  /**
   * Optional fields treat "" as absent. An empty input always posts an empty
   * string, so without this an untouched email field would fail format checks.
   *
   * `null` is accepted alongside it because `FormData.get` returns null for a
   * field that is not in the payload at all — which is every optional field the
   * short form omits, and any field a future variant stops rendering. A rendered
   * -but-empty input posts "", so this does not affect the current page; it stops
   * a dropped field from failing validation with a message about the wrong thing.
   */
  const optionalText = z
    .union([z.string(), z.null()])
    // A form posts a line break as two characters and maxlength counts it as
    // one, so a message of several lines at the limit read as over it.
    .transform((value) => (value ?? "").replace(/\r\n/g, "\n").trim())
    .transform((value) => (value === "" ? undefined : value))
    .optional();

  const optionalEmail = optionalText.refine(
    (value) =>
      value === undefined ||
      (value.length <= MAX_LENGTH.email && z.email().safeParse(value).success),
    { message: e.emailInvalid },
  );

  /** Optional free text with a ceiling. */
  const boundedText = (max: number, message: string) =>
    optionalText.refine((value) => value === undefined || value.length <= max, { message });

  /** The full contact-page form: every field. */
  const contactSchema = z.object({
    name,
    phone,
    email: optionalEmail,
    community: boundedText(MAX_LENGTH.community, e.communityLong(MAX_LENGTH.community)),
    message: boundedText(
      MAX_LENGTH.message,
      e.messageLong(MAX_LENGTH.message.toLocaleString("en-US")),
    ),
    /**
     * Not from the brief's field list. `interest` is a closed set, so an
     * unrecognised value means the payload was not produced by our form.
     * Required, and the form picks none for the visitor (checklist 86): a
     * default logged every lead that skipped it as its default.
     * Omitted entirely by the short form — see shortContactSchema.
     */
    interest: z.enum(INTERESTS, { message: e.interestMissing }),
  });

  /**
   * The short homepage form: name, email, phone, message, and nothing else.
   * Omitted rather than loosened, so the contact page's interest stays
   * required: the two forms cannot drift into one permissive schema.
   */
  const shortContactSchema = contactSchema.omit({ community: true, interest: true });

  /**
   * The hero's one field (HomeHero/HeroLead.tsx): an email and nothing else, so
   * here it is required, where every other form makes it optional.
   */
  const heroLeadSchema = z.object({
    email: z
      .string()
      .trim()
      .min(1, { message: e.emailMissing })
      .refine((value) => value.length <= MAX_LENGTH.email && z.email().safeParse(value).success, {
        message: e.emailInvalid,
      }),
  });

  return { contactSchema, shortContactSchema, heroLeadSchema };
}

const BY_LOCALE = Object.fromEntries(
  LOCALES.map((locale) => [locale, build(ui(locale).formErrors)]),
) as Record<Locale, ReturnType<typeof build>>;

/** The schemas whose messages are in this language. */
export const schemasFor = (locale: Locale) => BY_LOCALE[locale];

/** In English, as the tests and the types read them. */
export const { contactSchema, shortContactSchema, heroLeadSchema } = BY_LOCALE.en;

export type ContactInput = z.input<typeof contactSchema>;
export type ContactData = z.infer<typeof contactSchema>;
