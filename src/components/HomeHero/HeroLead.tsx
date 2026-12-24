"use client";

import { LocaleLink as Link } from "../LocaleLink";
import { useActionState, useEffect, useRef, useState } from "react";

import { submitHeroLead } from "../../app/[lang]/contact/actions";
import { INITIAL_STATE } from "../../app/[lang]/contact/state";
import { HONEYPOT_FIELD, LOCALE_FIELD, MAX_LENGTH } from "../../lib/contact-fields";
import { trackLead } from "../../lib/lead-events";
import { usePage } from "../../lib/use-page";
import { badlyTyped } from "../../lib/visit-check";
import { Button } from "../Button";
import styles from "./HomeHero.module.scss";

/**
 * The hero's email field, sent as a lead at once (Shivanshu, 2026-11-14); the
 * server validates it, and it works without JavaScript. The label is for
 * screen readers only, the site's one field without a visible label (WCAG
 * 2.4.6). Its ids differ from the enquiry form's "email" and "extra".
 */
export function HeroLead({ cta }: { cta: string }) {
  const [state, formAction, isPending] = useActionState(submitHeroLead, INITIAL_STATE);
  const input = useRef<HTMLInputElement>(null);
  const { locale, t } = usePage();

  const refused = state.status === "invalid" ? state.fieldErrors.email : undefined;
  const failed = state.status === "failed";
  // What the address was found to be as it was left (Shivanshu, 2026-12-23),
  // until the next answer from the server.
  const [typed, setTyped] = useState<{ after: typeof state; error?: string | undefined }>({
    after: state,
  });
  const error = (typed.after === state ? typed.error : undefined) ?? refused;

  // An answer that asks for a correction puts the visitor back in the field;
  // what is found as it is left never does, or the focus could not leave it.
  useEffect(() => {
    if (refused) input.current?.focus();
  }, [refused, state]);

  // A sent lead, for the analytics the visitor allows (lib/lead-events.ts).
  useEffect(() => {
    if (state.status === "ok") trackLead("hero_email");
  }, [state]);

  if (state.status === "ok") {
    return (
      <p className={styles.leadDone} role="status">
        {t.heroLead.done} <Link href="/visit">{t.heroLead.more}</Link>.
      </p>
    );
  }

  const values = state.status === "invalid" || failed ? state.values : undefined;
  const problem = error
    ? error
    : failed
      ? state.reason === "rate-limited"
        ? t.heroLead.rateLimited
        : t.heroLead.failed
      : undefined;

  return (
    <form
      className={styles.leadForm}
      action={formAction}
      noValidate
      data-clarity-mask="true"
      onSubmit={(event) => {
        if (isPending) event.preventDefault();
      }}
    >
      <div className={styles.field}>
        <label className="visually-hidden" htmlFor="hero-email">
          {t.heroLead.label}
        </label>
        <input
          ref={input}
          className={styles.input}
          id="hero-email"
          name="email"
          type="email"
          // Typed left to right in Arabic too: an address and a number are.
          dir="ltr"
          inputMode="email"
          autoComplete="email"
          placeholder={t.heroLead.placeholder}
          maxLength={MAX_LENGTH.email}
          defaultValue={values?.email}
          onBlur={({ target }) =>
            setTyped({ after: state, error: badlyTyped("email", target.value, t.formErrors) })
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={problem ? "hero-email-problem" : undefined}
        />
        <Button type="submit" variant="inverse" size="sm" loading={isPending}>
          {cta}
        </Button>
      </div>

      {/* The answer comes back in the page's language. */}
      <input type="hidden" name={LOCALE_FIELD} value={locale} />

      {problem ? (
        <p className={styles.leadProblem} id="hero-email-problem" role="alert">
          {problem}
        </p>
      ) : null}

      {/* The honeypot: hidden from sight, AT and Tab, never display:none. */}
      <div className="visually-hidden" aria-hidden="true">
        <label htmlFor="hero-extra">{t.form.leaveEmpty}</label>
        <input id="hero-extra" name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" />
      </div>
    </form>
  );
}
