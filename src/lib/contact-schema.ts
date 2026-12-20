import { z } from "zod";
import { ui, type Ui } from "../content/ui";
import { HONEYPOT_FIELD, INTERESTS, MAX_LENGTH } from "./contact-fields";
import { LOCALES, type Locale } from "./locale";
import { normalisePhone, UAE_PHONE } from "./phone";
import { canVisitOn } from "./visit-dates";
import { AUTOMATIONS, EMIRATES, PROPERTY_TYPES, STAGES, TIMES, VISIT_MAX } from "./visit-fields";

// Re-exported so the server side reads the whole contract from one place.
// The browser imports ./contact-fields and ./phone directly and never loads Zod.
export { HONEYPOT_FIELD, INTERESTS, MAX_LENGTH, normalisePhone, UAE_PHONE };

/**
 * The enquiry form's contract. The server is the only validator that matters —
 * the browser's own constraint validation is a convenience, not a boundary.
 *
 * Error strings live here rather than in the component so the message a field
 * shows and the message the server produced cannot drift apart.
 */

/**
 * Control and direction characters a one-line answer never needs (Compliance
 * C5, 2026-12-14): they reached the lead email as typed, where a right-to-left
 * override can make a line read as something it is not, and a line break can
 * make one answer read as two ("Villa 24", then a "Phone:" of its own).
 * \p{Cc} is U+0000-001F and U+007F-009F. ZWNJ and ZWJ (U+200C, U+200D) stay:
 * Persian and Urdu names need them to join and part their letters.
 */
export const LINE_STRIP = /[\p{Cc}\u061C\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/gu;

/**
 * The schemas in one language: the messages a visitor reads are the page's
 * (2.1.0). Built once per language, as the module loads.
 */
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
    community: boundedLine(MAX_LENGTH.community, e.communityLong(MAX_LENGTH.community)),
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

  /** A choice that can be left unmade: an unpicked group posts nothing. */
  const optionalChoice = <T extends string>(options: readonly T[]) =>
    optionalText.pipe(z.enum(options, { message: e.choiceInvalid }).optional());

  /**
   * The site-visit form (/visit, checklist 40). What is required: who, how to
   * reach them (a phone number or an email), the whole address, since nobody
   * can visit a home without it (both Shivanshu, 2026-12-20), and which day.
   * The rest is asked later when it is left out.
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
      // The calendar's own days, worked out again as the request arrives, so a
      // page left open past midnight cannot ask for a day that has gone. Not
      // `abort` on the one above, which would pass over the check below too.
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

  return { contactSchema, shortContactSchema, heroLeadSchema, visitSchema };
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
