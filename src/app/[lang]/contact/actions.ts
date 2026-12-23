"use server";

import { randomUUID } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { headers } from "next/headers";
import { Resend } from "resend";
import type { z } from "zod";

import { ui } from "../../../content/ui";
import { LOCALE_FIELD } from "../../../lib/contact-fields";
import { schemasFor, HONEYPOT_FIELD } from "../../../lib/contact-schema";
import { DEFAULT_LOCALE, isLocale, type Locale } from "../../../lib/locale";
import { getLegalDocument } from "../../../sanity/content";
import { ENQUIRY_WINDOW_MS, enquiryDedupe, enquiryKey } from "../../../lib/dedupe";
import { clientKey, enquiryLimiter, sharedLimitAllows } from "../../../lib/rate-limit";
import { longDate } from "../../../lib/visit-dates";
import { VISIT_FIELDS, type VisitTime } from "../../../lib/visit-fields";
import { submittedValues } from "./state";
import type { ContactState, FieldErrors } from "./state";

/**
 * The enquiry submission, shaped for useActionState. The success shape carries
 * the name and phone back: the form is gone when the confirmation renders, and
 * its copy uses both.
 *
 * A "use server" module may export only async functions; anything else fails
 * the whole module and every action 500s. Hence the state shape in ./state.ts.
 */

export async function submitEnquiry(
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  return handle("contact", formData, (data, locale) =>
    schemasFor(locale).contactSchema.safeParse({
      name: data.get("name"),
      phone: data.get("phone"),
      email: data.get("email"),
      message: data.get("message"),
      interest: data.get("interest"),
    }),
  );
}

/**
 * The homepage hero's email field, sent as a lead at once (Shivanshu,
 * 2026-11-14). Its own action, not a flag in the payload, which a visitor
 * controls and could use to skip the full form's required interest.
 */
export async function submitHeroLead(
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  return handle("hero", formData, (data, locale) =>
    schemasFor(locale).heroLeadSchema.safeParse({ email: data.get("email") }),
  );
}

/** The site-visit form (/visit): the enquiry's checks and email, its own schema. */
export async function submitVisit(_prev: ContactState, formData: FormData): Promise<ContactState> {
  return handle("visit", formData, (data, locale) =>
    schemasFor(locale).visitSchema.safeParse(
      Object.fromEntries(VISIT_FIELDS.map((field) => [field, data.get(field)])),
    ),
  );
}

/** What the schemas produce: the hero's field an email alone, a site visit a phone, an email or both. */
type Enquiry = {
  name?: string | undefined;
  phone?: string | undefined;
  email?: string | undefined;
  community?: string | undefined;
  message?: string | undefined;
  interest?: string | undefined;
  organisation?: string | undefined;
  emirate?: string | undefined;
  unit?: string | undefined;
  street?: string | undefined;
  propertyType?: string | undefined;
  stage?: string | undefined;
  automation?: string | undefined;
  /** YYYY-MM-DD. Only a site visit has a day and a time. */
  date?: string | undefined;
  time?: VisitTime | undefined;
};

/** The site's language the visitor wrote from, named for whoever answers. */
const LANGUAGE_NAMES: Readonly<Record<Locale, string>> = { en: "English", ar: "Arabic" };

/** The parts every action shares: honeypot, error shaping, delivery. */
async function handle(
  form: "contact" | "hero" | "visit",
  formData: FormData,
  parse: (data: FormData, locale: Locale) => z.ZodSafeParseResult<Enquiry>,
): Promise<ContactState> {
  // Only one of LOCALES is believed; anything else is English.
  const sent = formData.get(LOCALE_FIELD);
  const locale = isLocale(sent) ? sent : DEFAULT_LOCALE;
  // Honeypot first. A bot gets the success shape: an error would tell it which
  // field to skip. The log names the form only, enough to spot people tripping it.
  if (String(formData.get(HONEYPOT_FIELD) ?? "").trim() !== "") {
    console.info(JSON.stringify({ event: "honeypot", form }));
    return { status: "ok", name: "", phone: "" };
  }

  // Captured before validation, so both failure paths give the visitor their typing back.
  const values = submittedValues(formData);

  const parsed = parse(formData, locale);

  if (!parsed.success) {
    const fieldErrors: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      // First issue per field wins: there is one input to point at.
      if (typeof field === "string" && !(field in fieldErrors)) {
        fieldErrors[field as keyof FieldErrors] = issue.message;
      }
    }
    return { status: "invalid", fieldErrors, values };
  }

  // The ceiling on sends (Security System §11), after validation on purpose: a
  // send costs (the inbox, the Resend quota), and counting failed validations
  // would lock out a visitor who mistyped. A duplicate of an enquiry already
  // sent skips the limiter, so a refresh that re-posts costs no allowance.
  // The language is in the email, so it is in the key: the same words from the
  // other page are another email, and Resend refuses a key reused for one.
  const key = enquiryKey({ ...parsed.data, locale });

  try {
    // Inside the try: a shared limit that cannot answer refuses the send, and
    // is logged as one that failed, where the lead-delivery Monitor looks.
    if (!enquiryDedupe.has(key)) {
      const requestHeaders = await headers();
      const verdict = enquiryLimiter.take(clientKey(requestHeaders));
      if (!verdict.ok || !(await sharedLimitAllows(requestHeaders))) {
        return { status: "failed", reason: "rate-limited", values };
      }
    }
    // One email per identical enquiry in two minutes: in this isolate by
    // lib/dedupe.ts, and across all of them by Resend (sendKey).
    await enquiryDedupe.once(key, () => deliver(parsed.data, locale, sendKey(key)));
  } catch (error) {
    // Logged, never surfaced: it could carry the API key or the lead's data.
    console.error("[contact] delivery failed", error);
    return { status: "failed", values };
  }

  const { name = "", phone = "", email, date, time } = parsed.data;
  return { status: "ok", name, phone, ...(date && time ? { email, date, time } : {}) };
}

/**
 * Resend's own duplicate guard, which every Worker isolate shares: a second
 * send under one key in 24 hours returns the first's answer and sends nothing,
 * as long as the email is the same. So a press again after SEND_TIMEOUT_MS,
 * when the late send still arrives, or a refresh on another isolate, is one
 * email. Keyed by the same two minutes as the guard in memory, so the same
 * words sent again after them still arrive, as they always have.
 * A refusal under it (409) stays a failure: Resend does not say whether a send
 * that failed keeps its key, so it could be a lead that never went.
 */
const sendKey = (key: string) => `enquiry/${key}/${Math.floor(Date.now() / ENQUIRY_WINDOW_MS)}`;

/**
 * The privacy policy's version at send time, for the record, through the
 * page's own cache. If Sanity is down the lead still goes, saying why.
 */
async function policyVersion(): Promise<string> {
  try {
    // One version for both languages: the Arabic is the same document's.
    return (await getLegalDocument("privacy", "en")).version ?? "unversioned";
  } catch {
    return "unknown (content unavailable when sent)";
  }
}

/** An enquiry's own lines in the email, or a site visit's. */
function detailLines(data: Enquiry, locale: Locale): string[] {
  const line = (label: string, value: string | undefined) =>
    `${label}:`.padEnd(11) + (value ?? "not given");
  const who = [line("Name", data.name), line("Phone", data.phone), line("Email", data.email)];
  const language = line("Language", LANGUAGE_NAMES[locale]);
  if (!data.date || !data.time) {
    return [
      ...who,
      line("Interest", data.interest),
      language,
      "",
      "Message:",
      data.message ?? "not given",
    ];
  }
  return [
    "A site visit was asked for. Nothing is booked until you have agreed the day and time with them.",
    "",
    line("Day", `${longDate(data.date, "en-GB")} (${data.date})`),
    line("Time", `${data.time}, ${ui("en").visit.times[data.time].hours}`),
    "",
    ...who,
    line("Company", data.organisation),
    "",
    line("Emirate", data.emirate),
    line("Community", data.community),
    line("Home", data.unit),
    line("Street", data.street),
    "",
    line("Property", data.propertyType),
    line("Stage", data.stage),
    line("System", data.automation),
    language,
  ];
}

/**
 * Resend, server-side, so no CSP change. The client is built per call: at module
 * scope it would run at import, when the env may not be set during the build.
 * Every failure throws, so the caller shows the WhatsApp fallback rather than
 * claiming the enquiry arrived.
 */
async function deliver(data: Enquiry, locale: Locale, idempotencyKey: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.LEAD_EMAIL;
  const from = process.env.LEAD_FROM_EMAIL;

  const policy = await policyVersion();
  const lines = [
    ...detailLines(data, locale),
    "",
    // The inbox is the record of every lead: what these details may be used for,
    // under which policy, since when. No form asks about marketing.
    "Use these details to answer this enquiry only. The visitor was not asked about marketing, so send none.",
    // No time here: a retry must be the same email for Resend to send it once.
    // The email's own date says when.
    `Privacy policy at the time: ${policy}`,
  ];

  const email = {
    from: `Smarthaus enquiries <${from}>`,
    to,
    // The hero's lead has no name, so it goes by its address.
    subject: `${data.date ? "Site visit" : "New enquiry"} — ${data.name ?? data.email}`,
    text: lines.join("\n"),
    // Replies go to the lead, not the send-only address; email is optional.
    ...(data.email ? { replyTo: data.email } : {}),
  };

  // The e2e mail sink, since real sends from every form test exhausted the Resend
  // quota. Both variables are required: only playwright.config.ts's web server
  // sets PLAYWRIGHT, so a stray E2E_MAIL_SINK in production cannot divert a lead.
  const sink = process.env.PLAYWRIGHT === "1" ? process.env.E2E_MAIL_SINK : undefined;
  if (sink) {
    await mkdir(sink, { recursive: true });
    // Renamed into place, atomically, so a parallel reader never parses half a file.
    const file = join(sink, `${Date.now()}-${randomUUID()}`);
    await writeFile(`${file}.tmp`, JSON.stringify(email));
    await rename(`${file}.tmp`, `${file}.json`);
    return;
  }

  if (!apiKey || !to || !from) {
    throw new Error("[contact] RESEND_API_KEY, LEAD_EMAIL or LEAD_FROM_EMAIL is not set");
  }

  const { error } = await withTimeout(
    new Resend(apiKey).emails.send({ ...email, to, from: email.from }, { idempotencyKey }),
    SEND_TIMEOUT_MS,
  );

  // The SDK returns errors in the payload instead of rejecting.
  if (error) {
    throw new Error(`[contact] resend rejected the send: ${error.name} — ${error.message}`);
  }
}

/**
 * How long a visitor waits on Resend before the WhatsApp fallback, rather than
 * a hung API holding the form pending. A race, not an abort (the SDK takes no
 * signal), so a late send can still arrive: a duplicate lead is the lesser harm.
 */
const SEND_TIMEOUT_MS = 8_000;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ceiling = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`[contact] resend did not answer within ${ms}ms`)),
      ms,
    );
  });
  return Promise.race([work, ceiling]).finally(() => clearTimeout(timer));
}
