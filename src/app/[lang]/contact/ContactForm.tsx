"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { LocaleLink as Link } from "../../../components/LocaleLink";

import { Button } from "../../../components/Button";
import { HONEYPOT_FIELD, INTERESTS, LOCALE_FIELD, MAX_LENGTH } from "../../../lib/contact-fields";
import { whatsappLink } from "../../../lib/contact";
import { trackLead } from "../../../lib/lead-events";
import { usePage } from "../../../lib/use-page";
import type { ConsentCopy, ContactFormCopy } from "../../../sanity/types";
import { submitEnquiry, submitShortEnquiry } from "./actions";
import { INITIAL_STATE, type ContactState, type FieldErrors } from "./state";
import styles from "./page.module.scss";

/**
 * The enquiry form. The page's only client component.
 *
 * A real <form action={...}>, so it posts and validates with JavaScript
 * disabled — the CSP's form-action 'self' already covers that path. The state
 * hook upgrades it to an inline result rather than a navigation.
 */

/** Fields that can carry an error, in DOM order — the first one gets focus. */
// Order matters: the first failing field in this list is the one focused. The
// consent checkbox is last because it sits below the field grid, so sending a
// visitor there only happens when nothing above it also failed.
// Visual order, so the first field focused is the first one the eye meets.
const FOCUS_ORDER = [
  "name",
  "email",
  "phone",
  "community",
  "interest",
  "message",
  "contactConsent",
] as const;

/**
 * A field's error, when it has one, as its aria-describedby.
 *
 * No standing hint lines under the fields (2026-10-06, at Shivanshu's call).
 * The phone format WCAG 3.3.2 asks for upfront is in the field's label
 * instead; the message limit needs no notice, since maxLength stops the field
 * at it, and the server's error covers anything that gets past.
 */
function describedBy(id: string, error: string | undefined) {
  return error ? `${id}-error` : undefined;
}

/**
 * Every problem at once, above the form, as the one announcement
 * (Accessibility System §12: errors summarised, focus moved to the error
 * context). Each item links to its field. Focus still moves to the first
 * field, so the per-field messages are not alerts themselves: announcing each
 * one as well would read the same errors twice. They are read with their
 * field, through aria-describedby.
 */
function ErrorSummary({ errors }: { errors: FieldErrors }) {
  const { t } = usePage();
  const fields = FOCUS_ORDER.filter((field) => errors[field]);
  if (fields.length === 0) return null;
  return (
    <div className={styles.formError} role="alert">
      <p>{fields.length === 1 ? t.form.checkOne : t.form.checkMany}</p>
      <ul className={styles.errorList}>
        {fields.map((field) => (
          <li key={field}>
            <a className={styles.inlineLink} href={`#${field}`}>
              {errors[field]}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * `short` is the homepage form above the footer: name, email, phone, message.
 *
 * It is a variant of this component rather than a copy so the two cannot drift
 * — the autofill handling, the focus-on-error behaviour, the honeypot and the
 * confirmation are the parts most likely to rot in a duplicate.
 *
 * The variant picks the server action, and the action picks the schema. It is
 * deliberately NOT a field in the payload: a variant read from FormData is
 * attacker-controlled, and the full form's consent tick is what it would skip.
 */
export function ContactForm({
  variant = "full",
  copy,
  consent,
  whatsapp,
}: {
  variant?: "full" | "short";
  /** Labels and placeholders, from the contact page in Sanity. */
  copy: ContactFormCopy;
  /** The consent wording, from the consent document in Sanity. */
  consent: ConsentCopy["form"];
  /** The WhatsApp number, digits only, from the site settings. */
  whatsapp: string;
}) {
  const short = variant === "short";
  const [state, formAction, isPending] = useActionState(
    short ? submitShortEnquiry : submitEnquiry,
    INITIAL_STATE,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const { locale, t } = usePage();

  // Move focus to the first field that failed. Without this a keyboard or
  // screen-reader user is left at the submit button with errors above them
  // they were never told about.
  useEffect(() => {
    if (state.status !== "invalid") return;
    const first = FOCUS_ORDER.find((field) => field in state.fieldErrors);
    if (!first) return;
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }, [state]);

  // A sent lead, for the analytics the visitor allows. The honeypot answers a
  // bot with the same success on purpose, so one that runs scripts counts too;
  // both tools drop the bots they know.
  useEffect(() => {
    if (state.status === "ok") trackLead(short ? "home_form" : "contact_form");
  }, [state, short]);

  if (state.status === "ok") {
    return <Confirmation state={state} whatsapp={whatsappLink(whatsapp, copy.sentMessage)} />;
  }

  const errors = state.status === "invalid" ? state.fieldErrors : {};

  /**
   * What the visitor typed on the attempt that failed. An error must cost them
   * a correction, never the whole form.
   *
   * Keyed on status so the fields reset properly on a fresh render. Passed as
   * `defaultValue` rather than `value`: these stay uncontrolled inputs, so
   * typing needs no state round-trip and the re-render only supplies the
   * starting text.
   */
  const values = state.status === "invalid" || state.status === "failed" ? state.values : {};

  return (
    <form
      ref={formRef}
      action={formAction}
      className={styles.form}
      noValidate
      // A second layer over Clarity's own masking: what a visitor types is
      // never recorded (consent-content-deck.md §9).
      data-clarity-mask="true"
      // The submit button stays focusable while sending (see Submit), so it can
      // be pressed again; this is what stops a second send.
      onSubmit={(event) => {
        if (isPending) event.preventDefault();
      }}
    >
      {state.status === "invalid" && <ErrorSummary errors={state.fieldErrors} />}

      {/* Announces the send failure, which belongs to no single field. */}
      {state.status === "failed" && (
        <p className={styles.formError} role="alert">
          {state.reason === "rate-limited" ? t.form.rateLimited : t.form.failed}{" "}
          <a
            className={styles.inlineLink}
            href={whatsappLink(whatsapp, copy.failedMessage)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.messageWhatsApp}
            <span className="visually-hidden">{t.newTab}</span>
          </a>{" "}
          {t.form.pickUp}
        </p>
      )}

      <div className={styles.fields}>
        <Field id="name" label={copy.name.label} error={errors.name}>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            maxLength={MAX_LENGTH.name}
            defaultValue={values.name}
            placeholder={copy.name.placeholder}
            className={styles.input}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy("name", errors.name)}
          />
        </Field>

        <Field id="email" label={copy.email.label} error={errors.email}>
          <input
            id="email"
            name="email"
            type="email"
            // Typed left to right in Arabic too: an address and a number are.
            dir="ltr"
            autoComplete="email"
            maxLength={MAX_LENGTH.email}
            defaultValue={values.email}
            placeholder={copy.email.placeholder}
            className={styles.input}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={describedBy("email", errors.email)}
          />
        </Field>

        <Field id="phone" label={copy.phone.label} error={errors.phone}>
          {/* The prefix is adjacent text, not the input's value: someone typing
              a local 05… number would otherwise produce "+97105…". */}
          <span className={styles.prefix} aria-hidden="true">
            +971
          </span>
          <input
            id="phone"
            name="phone"
            type="tel"
            // Typed left to right in Arabic too: an address and a number are.
            dir="ltr"
            inputMode="tel"
            autoComplete="tel"
            maxLength={MAX_LENGTH.phone}
            defaultValue={values.phone}
            placeholder={copy.phone.placeholder}
            className={styles.input}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={describedBy("phone", errors.phone)}
          />
        </Field>

        {!short && (
          <Field id="community" label={copy.community.label} error={errors.community}>
            <input
              id="community"
              name="community"
              type="text"
              autoComplete="address-level2"
              maxLength={MAX_LENGTH.community}
              defaultValue={values.community}
              placeholder={copy.community.placeholder}
              className={styles.input}
              aria-invalid={errors.community ? true : undefined}
              aria-describedby={describedBy("community", errors.community)}
            />
          </Field>
        )}

        {!short && (
          <Field id="interest" label={copy.interest.label} error={errors.interest}>
            <select
              // A select reads defaultValue only as it mounts, so the choice a
              // failed attempt sent back mounts a new one: kept, it would have
              // to be picked again, a second error on the next send.
              key={values.interest ?? ""}
              id="interest"
              name="interest"
              // None chosen for the visitor (checklist 86): a default logged
              // every lead that skipped it as its default. The blank option
              // is disabled, so it posts nothing and the server asks.
              defaultValue={values.interest ?? ""}
              className={styles.select}
              aria-invalid={errors.interest ? true : undefined}
              aria-describedby={describedBy("interest", errors.interest)}
            >
              <option value="" disabled>
                {t.form.chooseOne}
              </option>
              {INTERESTS.map((interest) => (
                <option key={interest} value={interest}>
                  {t.interests[interest] ?? interest}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field id="message" label={copy.message.label} error={errors.message}>
          <input
            id="message"
            name="message"
            type="text"
            maxLength={MAX_LENGTH.message}
            defaultValue={values.message}
            placeholder={copy.message.placeholder}
            className={styles.input}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={describedBy("message", errors.message)}
          />
        </Field>
      </div>

      {/*
        Honeypot. Visually hidden rather than display:none — a display:none
        field is the first thing a competent bot skips, and axe flags a hidden
        labelled control. aria-hidden plus tabIndex keeps it out of the
        accessibility tree and the tab order, so no real user ever meets it.
      */}
      <div className={styles.honeypot} aria-hidden="true">
        <label htmlFor={HONEYPOT_FIELD}>{t.form.company}</label>
        <input
          id={HONEYPOT_FIELD}
          name={HONEYPOT_FIELD}
          type="text"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>
      {/* The answer comes back in the page's language. */}
      <input type="hidden" name={LOCALE_FIELD} value={locale} />

      {/*
        Consent, above the submit button and below the fields.

        Both start unticked. A pre-ticked consent box is basket sneaking, a
        named dark pattern, and it also makes the consent worthless: a tick the
        visitor did not make is not a choice.

        The two are separate fields rather than one because Legal §6 requires
        marketing consent to be distinct from service consent. Bundling them is
        exactly what that prohibits.
      */}
      {short ? (
        /*
          The notice-only variant, consent deck §6.4, which the deck calls the
          recommended alternative to the tick. No checkbox on the short form:
          the basis for answering an enquiry is "steps toward a contract", which
          the privacy policy already states and which needs no consent at all.

          The string is the same one the full form uses as its helper text, so
          the two surfaces cannot state different purposes for the same data.
        */
        <p className={styles.shortNotice}>
          {consent.required.helperLead}{" "}
          <Link href={consent.required.helperHref}>{consent.required.helperLinkText}</Link>.
        </p>
      ) : (
        <div className={styles.consents}>
          <Checkbox
            id="contactConsent"
            error={errors.contactConsent}
            label={
              <>
                {consent.required.label}{" "}
                {/* Visible text, not colour alone — a required marker a
                    colourblind visitor cannot see is not a marker. */}
                <span className={styles.requiredMarker}>{consent.required.marker}</span>
              </>
            }
            helper={
              <>
                {consent.required.helperLead}{" "}
                <Link href={consent.required.helperHref}>{consent.required.helperLinkText}</Link>.
              </>
            }
          />

          <Checkbox id="marketingConsent" label={consent.marketing.label} />
        </div>
      )}

      <Submit label={copy.submit} sending={copy.sending} />
    </form>
  );
}

/**
 * One consent checkbox.
 *
 * A native `<input type="checkbox">`, styled — never a styled div. The platform
 * gives keyboard operation, the accessibility tree, form semantics and the
 * `:checked` state for nothing, and the consent brief rules out reimplementing
 * them.
 *
 * The error attaches to this field, not the form. One field failed, and the
 * design should say which rather than red-flashing everything.
 *
 * If counsel takes the notice-only variant for the required box, this component
 * stays and the required instance becomes a line of static text: the label and
 * helper are already nodes, so nothing here needs rebuilding.
 */
function Checkbox({
  id,
  label,
  helper,
  error,
}: {
  id: string;
  label: React.ReactNode;
  helper?: React.ReactNode;
  error?: string | undefined;
}) {
  const helperId = helper ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={styles.consent} data-invalid={error ? "true" : undefined}>
      <div className={styles.consentRow}>
        <input
          id={id}
          name={id}
          type="checkbox"
          className={styles.checkbox}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        <label htmlFor={id} className={styles.consentLabel}>
          {label}
        </label>
      </div>
      {helper && (
        <p id={helperId} className={styles.consentHelper}>
          {helper}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.fieldError}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Split out so useFormStatus reads this form's pending state, not a parent's. */
function Submit({ label, sending }: { label: string; sending: string }) {
  const { pending } = useFormStatus();
  return (
    // The row owns the spacing and the left alignment; the button owns the
    // band. See Button.tsx for why it carries no margin of its own.
    <div className={styles.submitRow}>
      <Button type="submit" loading={pending}>
        {pending ? sending : label}
      </Button>
    </div>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {/* The focus ring lives on this wrapper, not the input: the phone row is
          two elements that read as one control, and two rings look like a bug. */}
      <div className={styles.control} data-invalid={error ? "true" : undefined}>
        {children}
      </div>
      {error && (
        <p id={`${id}-error`} className={styles.fieldError}>
          {error}
        </p>
      )}
    </div>
  );
}

function Confirmation({
  state,
  whatsapp,
}: {
  state: Extract<ContactState, { status: "ok" }>;
  /** The pre-filled WhatsApp link. */
  whatsapp: string;
}) {
  const { t } = usePage();
  return (
    <div
      className={styles.confirmation}
      role="status"
      // It repeats the visitor's name and number outside the form, as page
      // text, which Clarity records unless told not to. The policy promises
      // what is typed into a form never is, whatever the project's masking.
      data-clarity-mask="true"
    >
      <p className={styles.confirmationLead}>
        {t.form.thanks(state.name)} {t.form.callBack(state.phone)}
      </p>
      <p className={styles.confirmationBody}>{t.form.ratherNotWait}</p>
      <div className={styles.confirmationActions}>
        <Button href={whatsapp} target="_blank" rel="noopener noreferrer">
          {t.messageWhatsApp}
          <span className="visually-hidden">{t.newTab}</span>
        </Button>
        {/* The homepage's hardware, every part with its page: /solutions is
            a coming-soon page, out of every menu (2026-12-12). */}
        <Link className={styles.secondaryCta} href="/#hardware">
          {t.form.seeInstall}
        </Link>
      </div>
    </div>
  );
}
