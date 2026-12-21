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
import { enquiryDedupe, enquiryKey } from "../../../lib/dedupe";
import { clientKey, enquiryLimiter, sharedLimitAllows } from "../../../lib/rate-limit";
import { longDate } from "../../../lib/visit-dates";
import { VISIT_FIELDS, type VisitTime } from "../../../lib/visit-fields";
import { submittedValues } from "./state";
import type { ContactState, FieldErrors } from "./state";

/**
 * The enquiry submission. One action, one network call.
 *
 * Shaped for useActionState, so it takes the previous state and returns the
 * next one. The success shape carries the name and phone back because the form
 * is gone by the time the confirmation renders and the copy interpolates both.
 *
 * This file exports exactly one async function and nothing else. A "use server"
 * module is not allowed to export anything but async functions, and violating
 * that fails the whole module at evaluation — every action call 500s, not just
 * the offending export. The state shape lives in ./state.ts for that reason.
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
      community: data.get("community"),
      message: data.get("message"),
      interest: data.get("interest"),
    }),
  );
}

/**
 * The short homepage form. A separate action rather than a `variant` field on
 * the shared one, deliberately: a variant read out of FormData is attacker-
 * controlled, so anyone posting `variant=short` to the full form would skip the
 * interest it requires. Which schema runs is decided here, on the server, by
 * which action the component imported.
 */
export async function submitShortEnquiry(
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  return handle("short", formData, (data, locale) =>
    schemasFor(locale).shortContactSchema.safeParse({
      name: data.get("name"),
      phone: data.get("phone"),
      email: data.get("email"),
      message: data.get("message"),
    }),
  );
}

/**
 * The homepage hero's email field: an address and nothing else, sent as a lead
 * at once (Shivanshu, 2026-11-14). Its own action for the same reason the
 * short form has one: which schema runs is decided by which action the
 * component imported, never by anything in the payload.
 */
export async function submitHeroLead(
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  return handle("hero", formData, (data, locale) =>
    schemasFor(locale).heroLeadSchema.safeParse({ email: data.get("email") }),
  );
}

/**
 * The site-visit form (/visit). The same checks and the same one email as the
 * enquiry forms, with its own schema.
 */
export async function submitVisit(_prev: ContactState, formData: FormData): Promise<ContactState> {
  return handle("visit", formData, (data, locale) =>
    schemasFor(locale).visitSchema.safeParse(
      Object.fromEntries(VISIT_FIELDS.map((field) => [field, data.get(field)])),
    ),
  );
}

/**
 * What the schemas produce. The short form omits the optional half; the hero's
 * field gives an email alone, so there the name and the phone are absent; a
 * site visit has a phone number, an email or both.
 */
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
  form: "contact" | "short" | "hero" | "visit",
  formData: FormData,
  parse: (data: FormData, locale: Locale) => z.ZodSafeParseResult<Enquiry>,
): Promise<ContactState> {
  // The page's language, for the messages and the lead's language line. Only
  // one of LOCALES is believed; anything else is English.
  const sent = formData.get(LOCALE_FIELD);
  const locale = isLocale(sent) ? sent : DEFAULT_LOCALE;
  // Honeypot first, before validation. A bot gets the success shape and no
  // signal that it was caught — an error would tell it which field to skip.
  // The log has the form's name and nothing that was sent: enough to see a
  // trap that people are falling into.
  if (String(formData.get(HONEYPOT_FIELD) ?? "").trim() !== "") {
    console.info(JSON.stringify({ event: "honeypot", form }));
    return { status: "ok", name: "", phone: "" };
  }

  // Captured before validation, so both failure paths can hand the visitor
  // their typing back rather than clearing the form under them.
  const values = submittedValues(formData);

  const parsed = parse(formData, locale);

  if (!parsed.success) {
    const fieldErrors: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      // First issue per field wins. A field with two problems has one input to
      // point at, and the first is the one the user hits first.
      if (typeof field === "string" && !(field in fieldErrors)) {
        fieldErrors[field as keyof FieldErrors] = issue.message;
      }
    }
    return { status: "invalid", fieldErrors, values };
  }

  // The ceiling on sends (Security System §11). Checked after validation, on
  // purpose: a send is what costs something (an email in the inbox, a unit of
  // the Resend quota, which ran out on 2026-09-26), while a failed validation
  // costs nothing, and counting those would lock out a visitor who mistyped
  // their number a few times. The honeypot above still answers bots first.
  //
  // A duplicate of an enquiry already sent (or sending) is not a new send, so
  // it is answered before the limiter and costs no allowance: a refresh that
  // re-posts the confirmation must not count against the visitor.
  const key = enquiryKey(parsed.data);
  if (!enquiryDedupe.has(key)) {
    const requestHeaders = await headers();
    const verdict = enquiryLimiter.take(clientKey(requestHeaders));
    if (!verdict.ok || !(await sharedLimitAllows(requestHeaders))) {
      return { status: "failed", reason: "rate-limited", values };
    }
  }

  try {
    // One email per identical enquiry in two minutes (lib/dedupe.ts). A
    // duplicate gets the same confirmation the first did.
    await enquiryDedupe.once(key, () => deliver(parsed.data, locale));
  } catch (error) {
    // Logged server-side, never surfaced: the message could carry the API key
    // or the lead's own data, and neither belongs in a browser.
    console.error("[contact] delivery failed", error);
    return { status: "failed", values };
  }

  const { name = "", phone = "", email, date, time } = parsed.data;
  return { status: "ok", name, phone, ...(date && time ? { email, date, time } : {}) };
}

/**
 * Delivery. Resend, server-side — no CSP change, connect-src never sees it.
 *
 * The client is constructed per call rather than at module scope: this is a
 * "use server" module, which may export nothing but async functions, and a
 * module-level const is also evaluated at import time, when the env var may not
 * be there yet during build.
 *
 * Every failure path throws, so the caller's catch shows the WhatsApp fallback
 * rather than telling the lead their enquiry arrived when it did not.
 */
/**
 * The privacy policy's version when the enquiry was sent, for the record.
 * Read through the same cache as the page itself, so it costs no request on a
 * normal send. If Sanity cannot be reached, the lead still goes: losing an
 * enquiry over a footnote would be the worse failure, and the line says why
 * it is missing.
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
      line("Community", data.community),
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

async function deliver(data: Enquiry, locale: Locale = DEFAULT_LOCALE): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.LEAD_EMAIL;
  const from = process.env.LEAD_FROM_EMAIL;

  const policy = await policyVersion();
  const lines = [
    ...detailLines(data, locale),
    "",
    // For whoever reads the inbox, which is the record of every lead: what
    // these details may be used for, under which policy and since when. The
    // same for every form, since none asks about marketing.
    "Use these details to answer this enquiry only. The visitor was not asked about marketing, so send none.",
    `Privacy policy at the time: ${policy}`,
    `Sent at: ${new Date().toISOString()}`,
  ];

  const email = {
    from: `Smarthaus enquiries <${from}>`,
    to,
    // The hero's field gives no name, so its lead is known by its address.
    // A visit says so first, so the inbox shows them, and they can be counted.
    subject: `${data.date ? "Site visit" : "New enquiry"} — ${data.name ?? data.email}`,
    text: lines.join("\n"),
    // So a reply from the inbox goes to the lead, not to the send-only address.
    // Only set when they gave one; the schema makes email optional.
    ...(data.email ? { replyTo: data.email } : {}),
  };

  // The e2e mail sink. Every form test used to send real email, and on
  // 2026-09-26 that exhausted the Resend account's monthly quota. Under
  // Playwright the email is written to a file the tests read back instead, so
  // they can assert its exact content. Both variables are required: PLAYWRIGHT
  // is set only by playwright.config.ts's web server, never by a deployment, so
  // a stray E2E_MAIL_SINK in production cannot divert a lead. One test per CI
  // run still sends for real (e2e/delivery.spec.ts).
  const sink = process.env.PLAYWRIGHT === "1" ? process.env.E2E_MAIL_SINK : undefined;
  if (sink) {
    await mkdir(sink, { recursive: true });
    // Written whole under a name the tests skip, then renamed, which is
    // atomic: a parallel worker reading the sink never parses half a file.
    const file = join(sink, `${Date.now()}-${randomUUID()}`);
    await writeFile(`${file}.tmp`, JSON.stringify(email));
    await rename(`${file}.tmp`, `${file}.json`);
    return;
  }

  if (!apiKey || !to || !from) {
    throw new Error("[contact] RESEND_API_KEY, LEAD_EMAIL or LEAD_FROM_EMAIL is not set");
  }

  const { error } = await withTimeout(
    new Resend(apiKey).emails.send({ ...email, to, from: email.from }),
    SEND_TIMEOUT_MS,
  );

  // The SDK returns errors in the payload instead of rejecting, so a non-2xx
  // is silent unless it is checked and rethrown here.
  if (error) {
    throw new Error(`[contact] resend rejected the send: ${error.name} — ${error.message}`);
  }
}

/**
 * How long a visitor waits on Resend before seeing the WhatsApp fallback.
 * Without a ceiling a hung API holds the form's pending state indefinitely,
 * which reads as a broken site. Eight seconds is well past Resend's normal
 * answer and short of a visitor giving up.
 *
 * A race, not an abort signal: the SDK's typed options do not accept one. The
 * cost is that a send answering after the ceiling can still arrive, and the
 * visitor, told it failed, may send again. A duplicate lead is the lesser harm.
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
