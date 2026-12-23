"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { LocaleLink as Link } from "../../../components/LocaleLink";

import { Button } from "../../../components/Button";
import { HONEYPOT_FIELD, INTERESTS, LOCALE_FIELD, MAX_LENGTH } from "../../../lib/contact-fields";
import { whatsappLink } from "../../../lib/contact";
import { trackLead } from "../../../lib/lead-events";
import { usePage } from "../../../lib/use-page";
import { badlyTyped } from "../../../lib/visit-check";
import type { ConsentCopy, ContactFormCopy } from "../../../sanity/types";
import { submitEnquiry } from "./actions";
import { describedBy, Field } from "./Field";
import { INITIAL_STATE, type ContactState, type FieldErrors } from "./state";
import styles from "./page.module.scss";

/**
 * The enquiry form: a real <form action={...}>, so it posts and validates with
 * JavaScript off (the CSP's form-action 'self' covers it); with JS the state
 * hook shows the result inline.
 */

/** Fields that can carry an error, in DOM order — the first one gets focus. */
// Visual order, so the first field focused is the first one the eye meets.
const FOCUS_ORDER = ["name", "email", "phone", "interest", "message"] as const;

/**
 * Every problem at once, above the form, as the one announcement (Accessibility
 * System §12), each linking to its field. The per-field messages are not alerts,
 * or the errors would be read twice; each is read with its field via
 * aria-describedby.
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

export function ContactForm({
  copy,
  consent,
  whatsapp,
}: {
  /** Labels and placeholders, from the contact page in Sanity. */
  copy: ContactFormCopy;
  /** The consent wording, from the consent document in Sanity. */
  consent: ConsentCopy["form"];
  /** The WhatsApp number, digits only, from the site settings. */
  whatsapp: string;
}) {
  const [state, formAction, isPending] = useActionState(submitEnquiry, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const { locale, t } = usePage();
  // What a typed phone number or email was found to be as it was left, until
  // the next answer from the server, which then says it all.
  const [typed, setTyped] = useState<{ after: ContactState; errors: FieldErrors }>({
    after: state,
    errors: {},
  });
  const found = typed.after === state ? typed.errors : {};
  const leave = ({ target }: React.FocusEvent<HTMLInputElement>) => {
    const name = target.name as "phone" | "email";
    setTyped({
      after: state,
      errors: { ...found, [name]: badlyTyped(name, target.value, t.formErrors) },
    });
  };

  // Focus to the first field that failed, or a keyboard or screen-reader user is
  // left at the button with errors above them they were never told about.
  useEffect(() => {
    if (state.status !== "invalid") return;
    const first = FOCUS_ORDER.find((field) => field in state.fieldErrors);
    if (!first) return;
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }, [state]);

  // A sent lead, for the analytics the visitor allows. A bot the honeypot caught
  // that runs scripts counts too; both tools drop the bots they know.
  useEffect(() => {
    if (state.status === "ok") trackLead("contact_form");
  }, [state]);

  if (state.status === "ok") {
    return <Confirmation state={state} whatsapp={whatsappLink(whatsapp, copy.sentMessage)} />;
  }

  const errors: FieldErrors = {
    ...(state.status === "invalid" ? state.fieldErrors : {}),
    ...(found.email && { email: found.email }),
    ...(found.phone && { phone: found.phone }),
  };

  /**
   * What the visitor typed on the failed attempt: an error must cost a
   * correction, never the whole form. As `defaultValue`, so the inputs stay
   * uncontrolled and the re-render only supplies the starting text.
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

        <Field
          id="email"
          label={copy.email.label}
          error={errors.email}
          optional
          announce={Boolean(found.email)}
        >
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
            onBlur={leave}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={describedBy("email", errors.email)}
          />
        </Field>

        <Field
          id="phone"
          label={copy.phone.label}
          error={errors.phone}
          dir="ltr"
          announce={Boolean(found.phone)}
        >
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
            onBlur={leave}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={describedBy("phone", errors.phone)}
          />
        </Field>

        <Field id="interest" label={copy.interest.label} error={errors.interest}>
          <select
            // A select reads defaultValue only on mount, so a failed attempt's
            // choice mounts a new one, or it would have to be picked again.
            key={values.interest ?? ""}
            id="interest"
            name="interest"
            // None chosen for the visitor (checklist 86); the blank option is
            // disabled, so it posts nothing and the server asks.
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

        <Field id="message" label={copy.message.label} error={errors.message} optional wide>
          <textarea
            id="message"
            name="message"
            rows={3}
            maxLength={MAX_LENGTH.message}
            defaultValue={values.message}
            placeholder={copy.message.placeholder}
            className={styles.message}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={describedBy("message", errors.message)}
          />
        </Field>
      </div>

      {/* Honeypot, visually hidden rather than display:none, which a competent
          bot skips. aria-hidden and tabIndex keep it from every real user. */}
      <div className={styles.honeypot} aria-hidden="true">
        <label htmlFor={HONEYPOT_FIELD}>{t.form.leaveEmpty}</label>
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

      {/* A notice, no tick box (Shivanshu, 2026-12-20): answering an enquiry is
          a step toward a contract the visitor asked for, as the privacy policy
          says, so it needs no consent, and nobody is asked about marketing. */}
      <p className={styles.notice}>
        {consent.required.helperLead}{" "}
        <Link href={consent.required.helperHref}>{consent.required.helperLinkText}</Link>.
      </p>

      <Submit label={copy.submit} sending={copy.sending} />
    </form>
  );
}

/** Split out so useFormStatus reads this form's pending state, not a parent's. */
function Submit({ label, sending }: { label: string; sending: string }) {
  const { pending } = useFormStatus();
  return (
    // The row owns the spacing; see Button.tsx for why the button has no margin.
    <div className={styles.submitRow}>
      <Button type="submit" loading={pending}>
        {pending ? sending : label}
      </Button>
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
      // It repeats the visitor's name and number as page text, which Clarity
      // records unless told not; the policy promises what is typed never is.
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
        {/* Not /solutions, a coming-soon page out of every menu. */}
        <Link className={styles.secondaryCta} href="/#hardware">
          {t.form.seeInstall}
        </Link>
      </div>
    </div>
  );
}
