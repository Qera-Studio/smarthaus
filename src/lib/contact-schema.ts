import { z } from "zod";
import { ui, type Ui } from "../content/ui";
import { HONEYPOT_FIELD, INTERESTS, MAX_LENGTH } from "./contact-fields";
import { LOCALES, type Locale } from "./locale";
import { normalisePhone, UAE_PHONE } from "./phone";
import { canVisitOn } from "./visit-dates";
import { AUTOMATIONS, EMIRATES, PROPERTY_TYPES, STAGES, TIMES, VISIT_MAX } from "./visit-fields";

// The server reads the whole contract here; the browser imports ./contact-fields
// and ./phone directly and never loads Zod.
export { HONEYPOT_FIELD, INTERESTS, MAX_LENGTH, normalisePhone, UAE_PHONE };

/**
 * The forms' contract. The server is the only validator that matters; the
 * browser's constraint validation is a convenience, not a boundary.
 */

/**
 * Control and direction characters a one-line answer never needs (Compliance
 * C5): in the lead email a right-to-left override can disguise a line, and a
 * line break can forge one ("Villa 24", then a "Phone:" of its own). \p{Cc} is
 * U+0000-001F and U+007F-009F. ZWNJ and ZWJ (U+200C, U+200D) stay: Persian and
 * Urdu names need them to join and part their letters.
 */
export const LINE_STRIP = /[\p{Cc}\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/gu;

/** The schemas in one language, so a visitor reads the page's. Built once each, at load. */
function build(e: Ui["formErrors"]) {
  const oneLine = (value: string) => value.replace(LINE_STRIP, "");

  // Stripped first, so the trim, the missing check and the cap all see the answer as kept.
  const needed = (message: string, max: number, long: string) =>
    z.string().overwrite(oneLine).trim().min(1, { message }).max(max, { message: long });
  const nameOr = (message: string) => needed(message, MAX_LENGTH.name, e.nameLong(MAX_LENGTH.name));
  const name = nameOr(e.nameMissing);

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
   * Optional fields read "" (an empty input) as absent, and null too: that is
   * what FormData.get gives for a field not posted at all, such as an unpicked
   * choice on the visit form.
   */
  const optionalText = z
    .union([z.string(), z.null()])
    // A form posts a line break as two characters and maxlength counts one, so
    // a message of several lines at the limit read as over it.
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

  /** The same on one line, as everything but a message is. */
  const boundedLine = (max: number, message: string) =>
    optionalText
      .transform((value) => (value && oneLine(value).trim()) || undefined)
      .refine((value) => value === undefined || value.length <= max, { message });

  /** The full contact-page form: every field. */
  const contactSchema = z.object({
    name,
    phone,
    email: optionalEmail,
    message: boundedText(
      MAX_LENGTH.message,
      e.messageLong(MAX_LENGTH.message.toLocaleString("en-US")),
    ),
    /**
     * A closed set, so an unknown value is not from our form. Required, with no
     * default picked (checklist 86): a default logged every skip as itself.
     */
    interest: z.enum(INTERESTS, { message: e.interestMissing }),
  });

  /** The hero's one field (HomeHero/HeroLead.tsx), so the email is required here alone. */
  const heroLeadSchema = z.object({
    email: z
      .string()
      .trim()
      .min(1, { message: e.emailMissing })
      .refine((value) => value.length <= MAX_LENGTH.email && z.email().safeParse(value).success, {
        message: e.emailInvalid,
      }),
  });

  /** A choice that can be left unmade: an unpicked group posts nothing. */
  const optionalChoice = <T extends string>(options: readonly T[]) =>
    optionalText.pipe(z.enum(options, { message: e.choiceInvalid }).optional());

  /**
   * The site-visit form (/visit). Required: who, a phone or an email, the whole
   * address, since nobody can visit without it (Shivanshu, 2026-12-20), and the
   * day. The rest is asked later.
   */
  const visitAnswers = z.object({
    name: nameOr(e.visitNameMissing),
    phone: z
      .union([z.string(), z.null()])
      .transform((value) => normalisePhone(value ?? "") || undefined)
      .refine((value) => value === undefined || UAE_PHONE.test(value), {
        message: e.phoneInvalid,
      }),
    email: optionalEmail,
    organisation: boundedLine(VISIT_MAX, e.tooLong(VISIT_MAX)),
    emirate: z.enum(EMIRATES, { message: e.choiceInvalid }),
    community: needed(
      e.communityMissing,
      MAX_LENGTH.community,
      e.communityLong(MAX_LENGTH.community),
    ),
    unit: needed(e.unitMissing, VISIT_MAX, e.tooLong(VISIT_MAX)),
    street: needed(e.streetMissing, VISIT_MAX, e.tooLong(VISIT_MAX)),
    propertyType: optionalChoice(PROPERTY_TYPES),
    stage: optionalChoice(STAGES),
    automation: z.enum(AUTOMATIONS, { message: e.choiceInvalid }),
    // A field not in the payload at all is null: no day was picked.
    date: z
      .union([z.string(), z.null()])
      .transform((value) => value ?? "")
      .refine((value) => value !== "", { message: e.dateMissing })
      // Worked out again on arrival, so a page left open past midnight cannot ask
      // for a day that has gone. Not `abort` above, which would skip the check below.
      .refine((value) => value === "" || canVisitOn(value, new Date()), {
        message: e.dateInvalid,
      }),
    time: z.enum(TIMES, { message: e.choiceInvalid }),
  });
  const visitSchema = visitAnswers.refine(
    ({ phone, email }) => phone !== undefined || email !== undefined,
    // Whatever else was refused: the visitor hears of every slip at once.
    { path: ["phone"], message: e.reachMissing, when: () => true },
  );

  return { contactSchema, heroLeadSchema, visitSchema };
}

const BY_LOCALE = Object.fromEntries(
  LOCALES.map((locale) => [locale, build(ui(locale).formErrors)]),
) as Record<Locale, ReturnType<typeof build>>;

/** The schemas whose messages are in this language. */
export const schemasFor = (locale: Locale) => BY_LOCALE[locale];

/** In English, as the tests and the types read them. */
export const { contactSchema, heroLeadSchema } = BY_LOCALE.en;

export type ContactInput = z.input<typeof contactSchema>;
export type ContactData = z.infer<typeof contactSchema>;
