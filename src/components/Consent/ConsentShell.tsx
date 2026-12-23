"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ConsentCopy } from "../../sanity/types";
import {
  BANNER_DELAY_MS,
  BANNER_FADE_MS,
  BANNER_GUARD_MS,
  OPEN_PREFERENCES_EVENT,
  PREFERENCES_ROUTE,
  buildConsentRecord,
  hasOptOutSignal,
  readConsentCookie,
  readConsentState,
  serialiseConsentCookie,
  type ConsentState,
} from "../../lib/consent";
import { usePage } from "../../lib/use-page";
import { applyClarity } from "../../lib/clarity";
import { applyGa4 } from "../../lib/ga4";
import { aiAskPress, isWhatsAppPress, trackAiAsk, trackWhatsApp } from "../../lib/lead-events";
import { Switch } from "./Switch";
import styles from "./Consent.module.scss";

type ConsentShellProps = {
  /** The strings this client component draws itself; the rest arrive as rendered slots. */
  copy: Pick<ConsentCopy, "banner" | "prefs" | "state">;
  /** The banner's heading, body and policy link, server-rendered. */
  intro: ReactNode;
  /** The preferences panel's heading and intro. */
  panelIntro: ReactNode;
  /** Essential row copy: label, body. Carries the ids listed in `idPrefix`. */
  essential: ReactNode;
  /** Analytics row copy: the three paragraphs. */
  analytics: ReactNode;
  /**
   * Namespace for every id in this instance. From the server, not useId, because
   * the copy slots arrive already rendered with the ids. The layout's banner and
   * /cookie-preferences' panel share a page, and shared ids broke aria-labelledby.
   */
  idPrefix: string;
  /** The withdrawal note under the panel's buttons. */
  withdraw: ReactNode;
  /**
   * The always-open panel, for /cookie-preferences: one component for both, so
   * the page and the banner's panel cannot drift into two implementations.
   */
  standalone?: boolean;
};

/**
 * The consent mechanism's only client component. Every visible node arrives as
 * a server-rendered slot, so this file holds only state; state reaches CSS as
 * data attributes. The design brief behind it:
 * `git show 45dc6be4:src/content/legal/consent-design-brief.md`.
 *
 * Not a modal: no scrim, focus trap or scroll lock, since consent is not freely
 * given if the content is held hostage (a cookie wall is a named dark pattern).
 * `aria-live="polite"`: announce on appearance, never interrupt.
 *
 * No close button: dismissing without choosing is not consent, so a ✕ would be
 * a second, vaguer Decline, which is trick wording. Escape dismisses and stores
 * nothing, so the banner returns next visit; only Decline writes a record.
 *
 * The first render is always "undecided", matching the server HTML; the real
 * state resolves in an effect, so server and client markup never disagree.
 *
 * The panel replaces the banner rather than growing under it, so an unrendered
 * control cannot be focused, read or found, and focus is moved by hand.
 */
export function ConsentShell({
  copy,
  intro,
  panelIntro,
  essential,
  analytics,
  withdraw,
  idPrefix,
  standalone = false,
}: ConsentShellProps) {
  // Rendered as if it will ask, so the banner is in the server HTML: waiting
  // for hydration made it a phone's LCP at about 4s. Whether it shows before
  // hydration is the boot script's and Consent.module.scss' call, so a visitor
  // who has chosen never sees it flash.
  const [state, setState] = useState<ConsentState | null>(
    standalone ? null : { ask: true, analytics: false },
  );
  const [expanded, setExpanded] = useState(standalone);
  // What the switch says, not yet a decision: Save commits it.
  const [analyticsOn, setAnalyticsOn] = useState(false);
  // Set once the visitor moves the switch, so a re-read of the cookie (mount,
  // tab focus) cannot undo an unsaved choice, one made before hydration
  // included (e2e/consent.spec.ts, "before hydration").
  const touched = useRef(false);
  const chooseAnalytics = useCallback((on: boolean) => {
    touched.current = true;
    setAnalyticsOn(on);
  }, []);
  const [saved, setSaved] = useState(false);
  // The banner waits, fades in, and takes presses only once it has been seen.
  // Until then it is laid out in place, transparent and inert, so its room is
  // kept: mounted late, it covered a focused link and became the LCP.
  const [arrival, setArrival] = useState<"waiting" | "fading" | "here">("waiting");

  // Must match the ids Consent.tsx puts on the copy.
  const panelId = `${idPrefix}-panel`;
  const ids = {
    essential: `${idPrefix}-essential`,
    essentialLabel: `${idPrefix}-essential-label`,
    essentialBody: `${idPrefix}-essential-body`,
    analytics: `${idPrefix}-analytics`,
    analyticsLabel: `${idPrefix}-analytics-label`,
    analyticsBody: `${idPrefix}-analytics-body`,
  };
  const customiseRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // What had focus when the footer link opened the panel, so closing can hand
  // focus back when there is no banner to return to.
  const openerRef = useRef<HTMLElement | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  // The stage the focus effect last acted on. A "first run" flag did not
  // survive Strict Mode's double effect and focused the banner on page load.
  const lastStage = useRef(expanded);
  // The English path, so /ar/ and a prerendered /en/cookie-preferences match.
  const { locale, path: pathname } = usePage();

  // Resolve the stored choice after mount, and again on `focus`, so a choice
  // made in another tab is picked up here.
  useEffect(() => {
    /**
     * `force` is the development gate: the banner on every reload, whatever is
     * stored. It overrides `ask` only, and never writes a record.
     */
    const sync = (force = false) => {
      const next = readConsentState(readConsentCookie(document.cookie));
      setState(force ? { ...next, ask: true } : next);
      applyClarity(next);
      applyGa4(next);
      if (!touched.current) setAnalyticsOn(next.analytics);
      // React owns the banner from here: the pre-hydration CSS gate stops
      // applying. Also the e2e suite's hydration witness (e2e/checks.ts).
      document.documentElement.setAttribute("data-consent-ready", "");
    };

    // NODE_ENV is inlined, so a production build drops this branch: no flag a
    // visitor could flip.
    if (process.env.NODE_ENV === "development") {
      sync(true);
      // No `focus` listener: it would close the forced-open banner mid-look.
      return;
    }

    if (hasOptOutSignal()) {
      // Do Not Track or GPC: a decline on file with basis "signal", and never
      // the banner, since asking after a no is the nagging the deck prohibits.
      document.cookie = serialiseConsentCookie(buildConsentRecord(false, "signal"), {
        secure: window.location.protocol === "https:",
      });
    }

    sync();
    // `focus`, since `storage` never fires for cookies. Wrapped, because the
    // FocusEvent passed as `force` is truthy and would re-ask on every focus.
    const onFocus = () => sync();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  /**
   * The banner arrives BANNER_DELAY_MS after the loading splash has left (or
   * after mount, with no splash). The footer's panel does not wait, and neither
   * does Clarity, which starts cookieless at idle (Shivanshu, 2026-12-20).
   */
  useEffect(() => {
    if (standalone) return;
    const root = document.documentElement;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const start = () => {
      timers.push(
        setTimeout(
          () => setArrival((now) => (now === "waiting" ? "fading" : now)),
          BANNER_DELAY_MS,
        ),
        setTimeout(() => setArrival("here"), BANNER_DELAY_MS + BANNER_FADE_MS + BANNER_GUARD_MS),
      );
    };
    const covered = () => ["show", "leaving"].includes(root.getAttribute("data-splash") ?? "");
    const splash = new MutationObserver(() => {
      if (covered()) return;
      splash.disconnect();
      start();
    });
    if (covered()) splash.observe(root, { attributeFilter: ["data-splash"] });
    else start();
    return () => {
      splash.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [standalone]);

  /**
   * What the analytics hear besides page views (lib/lead-events.ts): the
   * page's language as a Clarity tag, and every WhatsApp and Ask your AI press,
   * heard once on the document. The banner's instance only, or a press on
   * /cookie-preferences would count twice.
   */
  useEffect(() => {
    if (standalone) return;
    window.clarity?.("set", "lang", locale);
    const onClick = (event: MouseEvent) => {
      if (isWhatsAppPress(event.target)) trackWhatsApp();
      const assistant = aiAskPress(event.target);
      if (assistant) trackAiAsk(assistant);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [standalone, locale]);

  const commit = useCallback(
    (allow: boolean) => {
      // No `Secure` on plain HTTP: Safari refuses it on loopback, which would
      // discard every choice in local dev and the WebKit e2e project.
      document.cookie = serialiseConsentCookie(buildConsentRecord(allow, "explicit"), {
        secure: window.location.protocol === "https:",
      });
      setState({ ask: false, analytics: allow });
      applyClarity({ ask: false, analytics: allow });
      applyGa4({ ask: false, analytics: allow });
      setAnalyticsOn(allow);
      touched.current = false;
      setSaved(true);
      setExpanded(standalone);
    },
    [standalone],
  );

  /**
   * Open the panel from the footer's link (PreferencesLink's window event),
   * the way back in once a choice is on file. Ignored on /cookie-preferences,
   * where this suppressed instance would pop open on the next navigation away.
   */
  useEffect(() => {
    if (standalone) return;
    const open = () => {
      if (pathname === PREFERENCES_ROUTE) return;
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setArrival("here");
      setExpanded(true);
    };
    window.addEventListener(OPEN_PREFERENCES_EVENT, open);
    return () => window.removeEventListener(OPEN_PREFERENCES_EVENT, open);
  }, [standalone, pathname]);

  /**
   * Publish the card's height as `--consent-card-block-size` on <html>
   * (globals.scss), so ScrollToTop and the footer clear it: below lg the
   * banner, on a higher z-index, would swallow the button's clicks. Measured,
   * since the height wraps differently per viewport, and WebKit has no
   * `anchor()`. The standalone card is in flow and overlaps nothing.
   */
  useEffect(() => {
    if (standalone) return;
    const card = cardRef.current;
    const root = document.documentElement;
    if (!card) {
      // A stale height would keep the button pushed up with no banner.
      root.style.removeProperty("--consent-card-block-size");
      return;
    }

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      // The border box: the content box left out the 1px border.
      const height = entry.borderBoxSize[0]!.blockSize;
      root.style.setProperty("--consent-card-block-size", `${Math.ceil(height)}px`);
    });
    observer.observe(card);

    return () => {
      observer.disconnect();
      root.style.removeProperty("--consent-card-block-size");
    };
    // The two stages differ in height, and the panel remounts the contents.
  }, [standalone, expanded, state?.ask]);

  /**
   * Move focus into the panel when it replaces the banner: the focused button
   * is unmounted, and focus would fall to <body>. The container takes focus,
   * not the switch, so a screen reader hears the intro that qualifies it.
   * Not standalone: stealing focus on page load would fail WCAG 3.2.5.
   */
  useEffect(() => {
    if (standalone) return;
    // Only when a stage replaced another: focusing on first render would steal
    // focus from whatever the visitor was doing (3.2.5).
    if (lastStage.current === expanded) return;
    lastStage.current = expanded;
    if (expanded) {
      panelRef.current?.focus();
      return;
    }
    // The footer link when that opened it, else the banner's freshly mounted button.
    (openerRef.current ?? customiseRef.current)?.focus();
    openerRef.current = null;
  }, [standalone, expanded]);

  // Escape: from the panel, back to the banner; from the banner, dismiss,
  // storing nothing. A layout effect, so the listener is attached in the
  // commit that shows the banner: attached after paint, CI's iPhone lost an
  // Escape pressed the moment it appeared.
  useLayoutEffect(() => {
    // Not while the banner waits: it dismissed a banner never seen.
    if (standalone || (!expanded && (state?.ask !== true || arrival === "waiting"))) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Not while the stylesheet hides it (a short screen's keyboard, the
      // phone menu); asked of the card so its conditions live in one place.
      const card = cardRef.current;
      if (!card) return;
      const { pointerEvents, visibility } = getComputedStyle(card);
      if (pointerEvents === "none" || visibility === "hidden") return;
      if (expanded) {
        // One stage at a time: reading the detail is not refusing. Focus is
        // restored by the focus effect once the banner is mounted again.
        setExpanded(false);
        return;
      }
      // No record: dismissal is not a decision.
      setState({ ask: false, analytics: false });
    };
    // Captured, to look before the menu's own Escape shuts it, which brings the
    // banner back.
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () => document.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [standalone, state?.ask, expanded, arrival]);

  // Nothing once a choice is on file, unless the footer opened the panel.
  if (!standalone && (state === null || (!state.ask && !expanded))) return null;

  // No banner on the preferences page: two regions of one name there fail
  // axe's landmark-unique, and the controls are already on screen.
  if (!standalone && pathname === PREFERENCES_ROUTE) return null;

  const reAsk =
    state?.reason === "expired"
      ? copy.state.expired
      : state?.reason === "version"
        ? copy.state.changed
        : null;

  return (
    <section
      ref={cardRef}
      className={styles.consent}
      // Without it the custom cursor dot is invisible on this ground (globals.scss).
      data-ground="dark"
      data-standalone={standalone || undefined}
      data-expanded={expanded || undefined}
      data-waiting={(!standalone && arrival === "waiting") || undefined}
      inert={!standalone && arrival !== "here"}
      // For the stylesheets that make room for the card, in either language:
      // a rule keyed to the English aria-label missed every Arabic page.
      data-consent-banner={standalone ? undefined : ""}
      // A region, not a dialog.
      aria-label={copy.prefs.heading}
      // Only the banner announces; the preferences page is navigated to.
      aria-live={standalone ? undefined : "polite"}
    >
      <div className={styles.inner}>
        {/* The banner stage, only while the panel is closed. */}
        {!standalone && !expanded && (
          <div className={styles.banner}>
            {/*
              Development only, since the dev gate forces the banner open on
              every reload. Stores nothing, as Escape. The shipped banner has no
              ✕ (see the top of this file), and e2e/consent.spec.ts holds that.
            */}
            {process.env.NODE_ENV === "development" && (
              <button
                type="button"
                className={styles.dismiss}
                aria-label="Dismiss (development only)"
                onClick={() => setState({ ask: false, analytics: false })}
              >
                {/* aria-hidden: the accessible name is on the button. */}
                <span aria-hidden="true">✕</span>
              </button>
            )}
            {reAsk && <p className={styles.reAsk}>{reAsk}</p>}
            {intro}

            <div className={styles.actions}>
              {/*
                Accept and Decline carry identical weight: a ghosted Decline is
                a named dark pattern and a [Base] non-negotiable in the Design
                System. If they must ever differ, reduce Accept; never promote
                Decline. "Choose what to share" may be quieter because it is no
                answer: it writes nothing, and making it as loud as Decline
                would push a visitor who wants to refuse down a longer path.
              */}
              <button type="button" className={styles.action} onClick={() => commit(true)}>
                {copy.banner.accept}
              </button>
              <button type="button" className={styles.action} onClick={() => commit(false)}>
                {copy.banner.decline}
              </button>
              <button
                ref={customiseRef}
                type="button"
                className={styles.customise}
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setExpanded(true)}
              >
                {copy.banner.customise}
              </button>
            </div>
          </div>
        )}

        {/* tabIndex -1: the focus effect moves focus here; no tab stop. */}
        {(standalone || expanded) && (
          <div id={panelId} ref={panelRef} tabIndex={-1} className={styles.panel}>
            {panelIntro}

            {/*
              Analytics first, against the deck's order: Essential first pushed
              the Clarity session-recording disclosure below the fold on a Pixel
              7, the one paragraph the brief says must not be buried.
            */}
            <div className={styles.rows}>
              <Row
                control={
                  <Switch
                    id={ids.analytics}
                    labelId={ids.analyticsLabel}
                    describedBy={ids.analyticsBody}
                    checked={analyticsOn}
                    onChange={chooseAnalytics}
                  />
                }
              >
                {analytics}
              </Row>

              <Row
                control={
                  // Visibly on, genuinely disabled: information, not an offer.
                  <>
                    <Switch
                      id={ids.essential}
                      labelId={ids.essentialLabel}
                      describedBy={ids.essentialBody}
                      checked
                      disabled
                    />
                    <span className={styles.stateLabel}>{copy.prefs.essential.state}</span>
                  </>
                }
              >
                {essential}
              </Row>
            </div>

            {/*
              No "Accept analytics" shortcut: Save does the same with the switch
              on, and a third button pushed the Clarity disclosure below the fold.
            */}
            <div className={styles.panelActions}>
              <button type="button" className={styles.primary} onClick={() => commit(analyticsOn)}>
                {copy.prefs.save}
              </button>
              {/*
                Back to the banner: without it, a pointer user who opened the
                panel to look could leave only by choosing, a cookie wall in
                miniature. Quiet, since it decides nothing.
              */}
              {!standalone && (
                <button type="button" className={styles.back} onClick={() => setExpanded(false)}>
                  {copy.prefs.back}
                </button>
              )}
            </div>

            {/* The only feedback after a save, announced politely: no toast. */}
            <p className={styles.status} role="status">
              {saved || standalone ? (analyticsOn ? copy.state.on : copy.state.off) : ""}
            </p>

            {withdraw}
          </div>
        )}
      </div>
    </section>
  );
}

/** One category row: copy on the start edge, control on the end edge. */
function Row({ control, children }: { control: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <div className={styles.rowBody}>{children}</div>
      <div className={styles.rowControl}>{control}</div>
    </div>
  );
}
