"use client";

import {
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";

import { Button } from "../../../components/Button";
import { LocaleLink as Link } from "../../../components/LocaleLink";
import { AREAS, EMIRATE_OUTLINES, PROPERTY_DRAWINGS } from "../../../content/visit";
import { whatsappLink } from "../../../lib/contact";
import { HONEYPOT_FIELD, LOCALE_FIELD, MAX_LENGTH } from "../../../lib/contact-fields";
import { trackLead, trackVisitStep } from "../../../lib/lead-events";
import { displayPhone, formatPhone, normalisePhone, UAE_PHONE } from "../../../lib/phone";
import { usePage } from "../../../lib/use-page";
import { checkVisit } from "../../../lib/visit-check";
import { longDate } from "../../../lib/visit-dates";
import {
  AUTOMATIONS,
  EMIRATES,
  PROPERTY_TYPES,
  TIMES,
  VISIT_FIELDS,
  VISIT_MAX,
  VISIT_START,
  VISIT_STEPS,
  type Automation,
  type Emirate,
  type PropertyType,
  type Stage,
  type VisitField,
  type VisitTime,
  type VisitValues,
} from "../../../lib/visit-fields";
import type { ConsentCopy, ContactFormCopy, VisitPage } from "../../../sanity/types";
import { submitVisit } from "../contact/actions";
import { describedBy, Field } from "../contact/Field";
import field from "../contact/page.module.scss";
import { INITIAL_STATE, type ContactState, type FieldErrors } from "../contact/state";
import { Calendar } from "./Calendar";
import styles from "./page.module.scss";
import { StageSlider } from "./StageSlider";
import { Summary, type SummarySection } from "./Summary";

/**
 * The site-visit form (checklist 40, Shivanshu's design of 2026-12-20): four
 * short steps on one card, the answers gathering beside it.
 *
 * One real <form>. Every step stays in the page with the ones not in hand
 * hidden, so Back finds what was typed, and the inputs are uncontrolled: the
 * form holds the answers, and `values` is a reading of it for what is drawn
 * from them. Without JavaScript the steps all show, one under another, and the
 * form posts as any form does.
 *
 * It is sent by hand rather than through the form's own action, which React
 * resets the form after and answers a dropped connection with the error page:
 * a send that fails must leave every answer where it was.
 */

const LAST = VISIT_STEPS.length;
const SUGGESTED = 6;

// A step that is complete opens the next one by itself: long enough after the
// answer for a tile to be seen to turn. With the card's new height it ends
// inside the half second in which a layout shift is put down to the visitor.
const BEAT_MS = 200;
const MORPH_MS = 280;
/** How long Next is deaf after that: a finger may be on its way to it. */
const DEAF_MS = 700;
const CONTROL = "a, button, input, label, select, summary, textarea, [data-chat]";

/** Where the visitor is: the step in hand, and the furthest one shown. */
type Place = {
  step: number;
  reached: number;
  /** The step to go back to, while an earlier one is being changed. */
  from?: number | undefined;
  /** Which way the step came in; none for the first, which is simply there. */
  way?: "on" | "back";
};

/** The first step holding a field that was refused. */
const stepWith = (errors: FieldErrors) =>
  VISIT_STEPS.findIndex(({ fields }) => fields.some((name) => errors[name])) + 1;

const read = (form: HTMLFormElement) => {
  const data = new FormData(form);
  return Object.fromEntries(
    VISIT_FIELDS.map((name) => [name, String(data.get(name) ?? "")]),
  ) as VisitValues;
};

export function VisitForm({
  copy,
  contact,
  privacy,
  whatsapp,
}: {
  copy: VisitPage;
  /** The name, email and phone fields, worded as on every other form. */
  contact: Pick<ContactFormCopy, "name" | "email" | "phone">;
  privacy: ConsentCopy["form"]["required"];
  /** The WhatsApp number, digits only, from the site settings. */
  whatsapp: string;
}) {
  const { locale, t } = usePage();
  const v = t.visit;
  // The answer to a form posted before, or without, JavaScript.
  const [posted, formAction] = useActionState(submitVisit, INITIAL_STATE);
  const [answer, setAnswer] = useState<ContactState>();
  const state = answer ?? posted;

  const [start] = useState<VisitValues>(() => ({
    ...VISIT_START,
    ...("values" in posted ? posted.values : {}),
  }));
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<FieldErrors>(
    posted.status === "invalid" ? posted.fieldErrors : {},
  );
  const [place, setPlace] = useState<Place>(() => {
    const step = posted.status === "failed" ? LAST : stepWith(errors) || 1;
    return { step, reached: step };
  });
  const [isPending, startTransition] = useTransition();

  const form = useRef<HTMLFormElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // What takes the focus once it is on the page. State, not a ref: it has to
  // arrive with the step it was set for. A redraw just before Next, its effects
  // still to run, took it to the heading of the step being left, which was then
  // hidden with the focus on it (2026-12-21, WebKit on a slow machine).
  const [aim, setAim] = useState<{ at: VisitField | "heading" }>();
  // The card's height as a step is left, for the next one to grow from.
  const tall = useRef<number>(undefined);
  // The move to come, when the last one was made, and what may stand in its
  // way: a step come back to and not changed, or what was pressed last.
  const soon = useRef<number>(undefined);
  const moved = useRef(-DEAF_MS);
  const untouched = useRef(false);
  const pressed = useRef<Element | "Tab">(null);

  // What is pressed says what a visitor is doing, where the focus does not:
  // Safari gives a button none. Any key or press is second thoughts.
  useEffect(() => {
    const heard = (event: Event) => {
      clearTimeout(soon.current);
      pressed.current =
        event.type === "pointerdown"
          ? (event.target as Element)
          : (event as KeyboardEvent).key === "Tab"
            ? "Tab"
            : null;
    };
    const types = ["pointerdown", "pointercancel", "keydown"];
    types.forEach((type) => document.addEventListener(type, heard, true));
    return () => {
      clearTimeout(soon.current);
      types.forEach((type) => document.removeEventListener(type, heard, true));
    };
  }, []);

  // The card grows or shrinks into its next step rather than jumping to it.
  useLayoutEffect(() => {
    const from = tall.current;
    tall.current = undefined;
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = card.current!;
    el.getAnimations().forEach((running) => running.cancel());
    el.animate(
      { height: [`${from}px`, `${el.offsetHeight}px`] },
      { duration: MORPH_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  });

  useEffect(() => {
    // The step that opened by itself is drawn: Next is held from here.
    if (moved.current === Infinity) moved.current = performance.now();
    if (!aim) return;
    if (aim.at === "heading") {
      card.current!.querySelector<HTMLElement>("div:not([hidden]) > [data-heading]")!.focus({
        preventScroll: true,
      });
      // The last step's foot is further down the page than the next one's head.
      if (card.current!.getBoundingClientRect().top < 0) card.current!.scrollIntoView();
      return;
    }
    // A field by its id, or a group by the first choice in it that can be made.
    (
      document.getElementById(aim.at) ??
      form.current!.querySelector<HTMLInputElement>(
        `[aria-labelledby="visit-${aim.at}"] [type="radio"]:enabled`,
      )
    )?.focus();
  }, [aim]);

  useEffect(() => {
    if (state.status === "ok") trackLead("visit_form");
  }, [state]);

  const slips = (names: readonly VisitField[], now: VisitValues) =>
    checkVisit(names, now, new Date(), t.formErrors);

  function go(step: number, from?: number) {
    if (step > place.reached) trackVisitStep(step);
    setPlace({
      step,
      from,
      reached: Math.max(step, place.reached),
      way: step > place.step ? "on" : "back",
    });
    untouched.current = step <= place.reached;
    setAim({ at: "heading" });
    tall.current = card.current!.offsetHeight;
  }

  /**
   * Opens the next step by itself, once every field of this one is filled in,
   * the optional ones too: whether to leave one out is the visitor's to say,
   * with Next (Shivanshu, 2026-12-20). Never the last, which only its button
   * sends. One that stays says what is wrong in it, and not what is missing.
   * The answers are read as they are now, not once the beat is over: what a
   * browser fills in meanwhile is still to be looked at.
   */
  function moveOn() {
    if (place.step === LAST) return;
    const now = read(form.current!);
    clearTimeout(soon.current);
    soon.current = window.setTimeout(() => {
      if (untouched.current) return;
      const { fields: names } = VISIT_STEPS[place.step - 1]!;
      const filled = names.filter((name) => now[name].trim() !== "");
      const wrong = slips(filled, now);
      setErrors((old) => ({ ...old, ...wrong }));
      if (filled.length < names.length || Object.keys(wrong).length > 0) return;
      moved.current = Infinity;
      setErrors({});
      go(place.from ?? place.step + 1);
    }, BEAT_MS);
  }

  /** A typed answer is finished once it is left for nothing else on the page. */
  function leave({ target, relatedTarget }: React.FocusEvent<HTMLInputElement>) {
    const at = pressed.current;
    if (
      // Not any focus: a press on the heading, or on <main>, gives them it.
      (relatedTarget as Element | null)?.closest(CONTROL) ||
      // Tab can leave the page altogether, for the browser's own bar.
      at === "Tab" ||
      // Another tab or app: the field still has the focus when they are back.
      document.activeElement === target ||
      target.closest("[hidden]") ||
      (at !== target && at?.closest(CONTROL))
    )
      return;
    moveOn();
  }

  /** Takes the form as it stands, and lets go of the errors on what changed. */
  function update(patch: Partial<VisitValues> = {}) {
    untouched.current = false;
    const now = { ...read(form.current!), ...patch };
    const same = (name: VisitField) => now[name] === values[name];
    setValues(now);
    setErrors((old) =>
      Object.fromEntries(
        Object.entries(old).filter(([name]) =>
          // An empty phone number is refused for want of an email as well.
          name === "phone" && now.phone === ""
            ? same("phone") && same("email")
            : same(name as VisitField),
        ),
      ),
    );
  }

  function refuse(found: FieldErrors) {
    setErrors(found);
    const step = stepWith(found);
    if (step !== place.step) go(step, place.from ?? place.step);
    setAim({ at: VISIT_FIELDS.find((name) => found[name])! });
  }

  function send(data: FormData) {
    setAnswer(undefined);
    startTransition(async () => {
      let reply: ContactState;
      try {
        reply = await submitVisit(INITIAL_STATE, data);
      } catch {
        reply = { status: "failed", values: {} };
      }
      if (reply.status === "invalid") return refuse(reply.fieldErrors);
      if (reply.status === "ok") {
        setAim({ at: "heading" });
        tall.current = card.current!.offsetHeight;
      }
      setAnswer(reply);
    });
  }

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || event.timeStamp - moved.current < DEAF_MS) return;
    const now = read(event.currentTarget);
    setValues(now);
    const sending = place.step === LAST && !place.from;
    // Every step is looked over before it is sent: one can be changed and
    // left again without its Save.
    const found = slips(sending ? VISIT_FIELDS : VISIT_STEPS[place.step - 1]!.fields, now);
    if (Object.keys(found).length > 0) return refuse(found);
    setErrors({});
    if (sending) send(new FormData(event.currentTarget));
    else go(place.from ?? place.step + 1);
  }

  const done = state.status === "ok";
  const fields = { ...contact, ...copy.fields, organisation: copy.fields.company };
  const said = (name: VisitField, value: string): string => {
    switch (name) {
      case "phone":
        return displayPhone(value);
      case "propertyType":
        return v.propertyTypes[value as PropertyType];
      case "stage":
        return v.stages[value as Stage];
      case "automation":
        return v.automations[value as Automation];
      case "date":
        return longDate(value, t.intl);
      case "time":
        return `${v.times[value as VisitTime].label}, ${v.times[value as VisitTime].hours}`;
      default:
        return value.trim();
    }
  };
  // Written as an address is, on two lines, rather than a row for each part.
  const address = [
    [values.unit, values.street],
    [values.community, v.emirates[values.emirate as Emirate]],
  ]
    .map((line) =>
      line
        .map((part) => part.trim())
        .filter(Boolean)
        .join(v.comma),
    )
    .filter(Boolean)
    .join(`${v.comma.trimEnd()}\n`);
  const sections: SummarySection[] = VISIT_STEPS.slice(0, place.reached).flatMap(
    ({ id, fields: names }, i) => {
      const rows: SummarySection["rows"] =
        id === "address"
          ? [{ field: id, label: copy.steps.address.name, value: address }]
          : names
              .filter((name) => values[name].trim() !== "")
              .map((name) => ({
                field: name,
                label: fields[name].label,
                value: said(name, values[name]),
              }));
      return rows.length > 0 ? [{ step: i + 1, name: copy.steps[id].name, rows }] : [];
    },
  );

  /** A text field, its words from the Studio. */
  const text = (
    name: "name" | "organisation" | "phone" | "email" | "community" | "unit" | "street",
    { prefix, optional = false, hint, ...input }: TextProps = {},
  ) => (
    <Field
      id={name}
      label={fields[name].label}
      error={errors[name]}
      optional={optional}
      announce
      dir={prefix ? "ltr" : undefined}
    >
      {prefix}
      <input
        type="text"
        maxLength={VISIT_MAX}
        {...input}
        id={name}
        name={name}
        defaultValue={start[name]}
        onBlur={leave}
        placeholder={fields[name].placeholder}
        className={field.input}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={
          [describedBy(name, errors[name]), hint].filter(Boolean).join(" ") || undefined
        }
      />
    </Field>
  );

  /** One choice in a group: a native radio, and the tile it is drawn as. */
  const choice = (
    name: "emirate" | "propertyType" | "automation" | "time",
    value: string,
    children: ReactNode,
  ) => (
    <label key={value} className={styles.tile}>
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={start[name] === value}
        // The last question of its step. A press and not a key, whose arrows
        // click too, and a press on the one chosen already as well.
        onClick={
          name === "automation"
            ? ({ target }) => {
                if (target === pressed.current) moveOn();
              }
            : undefined
        }
        className={styles.radio}
      />
      {children}
    </label>
  );

  /** A question that can be left out can be taken back, once it is answered. */
  function clear(name: "propertyType" | "stage") {
    form
      .current!.querySelectorAll<HTMLInputElement>(`[name="${name}"]:checked`)
      .forEach((input) => (input.checked = false));
    update({ [name]: "" });
    setAim({ at: name });
  }

  const areas = AREAS[locale][values.emirate as Emirate];
  const typed = values.community.trim().toLowerCase();
  const suggested = areas.some((area) => area.toLowerCase() === typed)
    ? []
    : areas.filter((area) => area.toLowerCase().includes(typed)).slice(0, SUGGESTED);

  const step = (n: number, body: ReactNode) => {
    const { id } = VISIT_STEPS[n - 1]!;
    return (
      <div key={id} className={styles.step} hidden={n !== place.step}>
        <h2
          className={styles.heading}
          tabIndex={-1}
          data-heading=""
          aria-describedby="visit-progress"
        >
          {copy.steps[id].heading}
        </h2>
        {body}
      </div>
    );
  };

  return (
    <div className={styles.body}>
      <Summary
        sections={sections}
        step={done ? 0 : place.step}
        reached={done ? LAST + 1 : place.reached}
        onEdit={done ? undefined : (to) => go(to, leaving(place, to))}
      />
      <div ref={card} className={styles.card} data-clarity-mask="true">
        {done ? (
          <Asked state={state} />
        ) : (
          // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the keys are the radios', heard once for all of them
          <form
            ref={form}
            action={formAction}
            onSubmit={submit}
            onChange={(event) => {
              const input = event.target as unknown as HTMLInputElement;
              // The stage's slider and the calendar answer for themselves.
              if (!VISIT_FIELDS.includes(input.name as VisitField)) return;
              if (input.name === "phone" && input.selectionStart === input.value.length)
                input.value = formatPhone(input.value);
              if (input.name === "emirate" && areas.includes(values.community))
                form.current!.querySelector<HTMLInputElement>("#community")!.value = "";
              update();
              // Typed, and not pasted or filled in by the browser, which may
              // have given an email that is still to be looked at.
              const { data } = event.nativeEvent as InputEvent;
              if (
                input.name === "phone" &&
                data?.length === 1 &&
                UAE_PHONE.test(normalisePhone(input.value))
              )
                moveOn();
            }}
            // Safari moves through a group by its arrows without scrolling, so
            // a choice could be under what floats over the page's foot.
            onKeyUp={({ target }) => {
              if ((target as HTMLElement).matches("[type=radio]"))
                (target as HTMLElement).scrollIntoView({ block: "nearest" });
            }}
            className={styles.form}
            data-way={place.way}
            noValidate
          >
            <div className={styles.progress} data-js="">
              <p>
                <span id="visit-progress">{v.step(place.step, LAST)}</span>
                <span>
                  {place.from
                    ? v.editing(place.from)
                    : copy.steps[VISIT_STEPS[place.step - 1]!.id].hint}
                </span>
              </p>
              <div aria-hidden="true">
                {VISIT_STEPS.map(({ id }, i) => (
                  <span key={id} data-on={i < place.step || undefined} />
                ))}
              </div>
            </div>

            {step(
              1,
              <div className={field.fields}>
                {/* Nothing opens without JavaScript: every step is there. */}
                <p className={`${styles.hint} ${styles.over}`} data-js="">
                  {v.opensNext}
                </p>
                {text("name", { autoComplete: "name", maxLength: MAX_LENGTH.name })}
                {text("organisation", { autoComplete: "organization", optional: true })}
                {/* Before the two it is about, neither of them marked. */}
                <p id="visit-reach" className={`${styles.hint} ${styles.over}`}>
                  {v.reachHint}
                </p>
                {text("phone", {
                  type: "tel",
                  dir: "ltr",
                  inputMode: "tel",
                  autoComplete: "tel",
                  maxLength: MAX_LENGTH.phone,
                  hint: "visit-reach",
                  prefix: (
                    <span className={field.prefix} aria-hidden="true">
                      +971
                    </span>
                  ),
                })}
                {text("email", {
                  type: "email",
                  dir: "ltr",
                  autoComplete: "email",
                  maxLength: MAX_LENGTH.email,
                  hint: "visit-reach",
                })}
              </div>,
            )}

            {step(
              2,
              <>
                <Group name="emirate" label={fields.emirate.label}>
                  <div className={styles.emirates}>
                    {EMIRATES.map((emirate) =>
                      choice(
                        "emirate",
                        emirate,
                        <>
                          <svg viewBox="0 0 48 40" aria-hidden="true">
                            <path d={EMIRATE_OUTLINES[emirate]} />
                          </svg>
                          {v.emirates[emirate]}
                        </>,
                      ),
                    )}
                  </div>
                </Group>
                <div>
                  {text("community", {
                    autoComplete: "address-level3",
                    maxLength: MAX_LENGTH.community,
                  })}
                  {suggested.length > 0 && (
                    <div
                      className={styles.suggested}
                      role="group"
                      aria-label={v.suggested}
                      data-js=""
                    >
                      {suggested.map((area) => (
                        <button
                          key={area}
                          type="button"
                          onClick={(event) => {
                            form.current!.querySelector<HTMLInputElement>("#community")!.value =
                              area;
                            update();
                            // The button goes with the choice. From a keyboard
                            // the field takes the focus; from a finger it would
                            // only bring the phone's keyboard up.
                            if (event.detail === 0) setAim({ at: "community" });
                            else moveOn();
                          }}
                        >
                          {area}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className={field.fields}>
                  {text("unit")}
                  {text("street", { autoComplete: "address-line1" })}
                </div>
              </>,
            )}

            {step(
              3,
              <>
                <Group
                  name="propertyType"
                  label={fields.propertyType.label}
                  optional
                  onClear={values.propertyType ? () => clear("propertyType") : undefined}
                >
                  <div className={styles.types}>
                    {PROPERTY_TYPES.map((type) =>
                      choice(
                        "propertyType",
                        type,
                        <>
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d={PROPERTY_DRAWINGS[type]} />
                          </svg>
                          {v.propertyTypes[type]}
                        </>,
                      ),
                    )}
                  </div>
                </Group>
                {/* A question only a script can ask, and nobody has to answer. */}
                <div data-js="">
                  <Group
                    name="stage"
                    role="group"
                    label={fields.stage.label}
                    optional
                    onClear={values.stage ? () => clear("stage") : undefined}
                  >
                    <StageSlider
                      labelledBy="visit-stage"
                      stage={values.stage as Stage | ""}
                      onPick={(stage) => update({ stage })}
                    />
                  </Group>
                </div>
                <Group name="automation" label={fields.automation.label}>
                  <div className={styles.systems}>
                    {AUTOMATIONS.map((kind) => choice("automation", kind, v.automations[kind]))}
                  </div>
                </Group>
              </>,
            )}

            {step(
              4,
              <>
                <div className={styles.when}>
                  {/* First, so its day is the one read if both are sent. */}
                  <noscript>
                    <Field id="date" label={fields.date.label} error={errors.date}>
                      <input
                        id="date"
                        name="date"
                        type="date"
                        defaultValue={start.date}
                        className={field.input}
                      />
                    </Field>
                  </noscript>
                  {/* Drawn once it is needed, so the days are the visitor's
                      own today and never the day the page was built. */}
                  {place.reached === LAST && (
                    <Calendar
                      label={fields.date.label}
                      date={values.date}
                      error={errors.date}
                      onPick={(date) => update({ date })}
                    />
                  )}
                  <Group name="time" label={fields.time.label}>
                    <div className={styles.times}>
                      {TIMES.map((time) =>
                        choice(
                          "time",
                          time,
                          <>
                            {v.times[time].label} <span>{v.times[time].hours}</span>
                          </>,
                        ),
                      )}
                    </div>
                    <p className={styles.hint}>{copy.confirmNote}</p>
                  </Group>
                </div>
                <p className={styles.hint}>
                  {copy.privacyLead} <Link href={privacy.helperHref}>{privacy.helperLinkText}</Link>
                  .
                </p>
                {state.status === "failed" && (
                  <p className={field.formError} role="alert">
                    {state.reason === "rate-limited" ? t.form.rateLimited : t.form.failed}{" "}
                    <a
                      className={field.inlineLink}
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
              </>,
            )}

            {/* The honeypot: see ContactForm. */}
            <div className={field.honeypot} aria-hidden="true">
              <label htmlFor={HONEYPOT_FIELD}>{t.form.leaveEmpty}</label>
              <input
                id={HONEYPOT_FIELD}
                name={HONEYPOT_FIELD}
                type="text"
                tabIndex={-1}
                autoComplete="off"
              />
            </div>
            <input type="hidden" name={LOCALE_FIELD} value={locale} />

            <div className={styles.nav} data-js="" data-keep-clear="">
              {place.step > 1 && !place.from && (
                <button type="button" className={styles.back} onClick={() => go(place.step - 1)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M19 12H5M11 6l-6 6 6 6" />
                  </svg>
                  {t.back}
                </button>
              )}
              {/* One button, whatever the step: Enter in a field presses it. */}
              <Button type="submit" loading={isPending}>
                {isPending
                  ? copy.sending
                  : place.from
                    ? v.save
                    : place.step === LAST
                      ? copy.submit
                      : v.next}
              </Button>
            </div>
            <noscript>
              <Button type="submit">{copy.submit}</Button>
            </noscript>
          </form>
        )}
      </div>
    </div>
  );
}

type TextProps = Omit<ComponentPropsWithoutRef<"input">, "prefix"> & {
  prefix?: ReactNode;
  optional?: boolean;
  /** The id of a line that says more about it, read out with its error. */
  hint?: string;
};

/** The step Save returns to: where the visitor was before the first Edit. */
function leaving(place: Place, to: number) {
  const from = place.from ?? place.step;
  return from === to ? undefined : from;
}

/** A question answered by a choice: its words, then the choices. */
function Group({
  name,
  label,
  role = "radiogroup",
  optional = false,
  onClear,
  children,
}: {
  name: VisitField;
  label: string;
  role?: "radiogroup" | "group";
  optional?: boolean;
  /** Takes the answer back, once there is one. */
  onClear?: (() => void) | undefined;
  children: ReactNode;
}) {
  const { t } = usePage();
  return (
    <div role={role} aria-labelledby={`visit-${name}`} className={styles.group}>
      <div className={styles.groupHead}>
        <span id={`visit-${name}`} className={field.label}>
          {label}
          {optional && <span className={field.optional}> {t.form.optional}</span>}
        </span>
        {onClear && (
          <button type="button" className={styles.textButton} onClick={onClear}>
            {t.visit.clear}
            <span className="visually-hidden"> {label}</span>
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/** What the visitor sees once the visit is asked for. */
function Asked({ state }: { state: Extract<ContactState, { status: "ok" }> }) {
  const { t } = usePage();
  const v = t.visit;
  const { name, phone, email, date, time } = state;
  return (
    <div className={styles.asked}>
      <span className={styles.askedTick} aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 12l5 5 9-10" />
        </svg>
      </span>
      <h2 className={styles.heading} tabIndex={-1} data-heading="" aria-describedby="visit-asked">
        {v.doneTitle(name.trim().split(/\s+/)[0]!)}
      </h2>
      {date && time && (
        <p id="visit-asked">
          {v.doneBody(
            longDate(date, t.intl),
            v.times[time].said,
            v.times[time].hours,
            phone ? v.doneByCall(displayPhone(phone)) : v.doneByEmail(email!),
          )}
        </p>
      )}
      <p className={styles.hint}>{v.doneChange}</p>
      <Button href="/">{t.backHome}</Button>
    </div>
  );
}
