/**
 * The consent record: reading, writing and deciding what it means. Pure, and
 * unit-tested directly, because every rule here is a legal obligation.
 *
 * Schema and storage are `src/content/legal/consent-content-deck.md` §10. Re-read
 * it before changing them: the field set is the record Legal System §6 requires
 * (what was consented to, when, which notice version).
 */

/** Cookie name, per deck §10. */
export const CONSENT_COOKIE = "smarthaus_consent";

/**
 * The cookie controls' permanent route (Legal §6: withdrawal as easy as consent,
 * without JavaScript or the banner). With JS the footer's link opens the panel
 * in place instead.
 */
export const PREFERENCES_ROUTE = "/cookie-preferences";

/**
 * Window event that opens the preferences panel in place: the footer's
 * PreferencesLink (a Server Component's tree) and ConsentShell are unrelated
 * trees, and an event crosses that without either importing the other.
 */
export const OPEN_PREFERENCES_EVENT = "smarthaus:consent:open";

/**
 * Notice version the stored record was agreed against. Bumping it re-asks
 * everyone, so ONLY for a material change (a new tool, category or purpose),
 * never a copy edit: re-asking for that is nagging, which the deck prohibits.
 * "1.0.0", not the documents' `0.1.0-draft`, because deck §10's schema says so.
 */
export const CONSENT_VERSION = "1.0.0";

/**
 * How long a choice holds, in days (12 months, deck §10). Also the re-ask
 * window: a decline is honoured for all of it, with no reminder.
 */
export const CONSENT_MAX_AGE_DAYS = 365;

/** Before the banner fades in, counted from the splash lifting (Shivanshu, 2026-12-20). */
export const BANNER_DELAY_MS = 2500;
/** The fade, in step with --consent-fade in Consent.module.scss. */
export const BANNER_FADE_MS = 400;
/**
 * And this long after it before the banner takes a press, so a tap already on
 * its way to the page never lands on Accept and records a consent nobody gave.
 */
export const BANNER_GUARD_MS = 500;

/**
 * Kept apart because they differ in law: `explicit` is the visitor's choice in
 * the banner or panel; `signal` is Do Not Track or Global Privacy Control,
 * honoured as a decline without showing the banner.
 */
export type ConsentBasis = "explicit" | "signal";

export type ConsentRecord = {
  /** Notice version agreed to. */
  version: string;
  /** ISO 8601, UTC. */
  timestamp: string;
  analytics: boolean;
  basis: ConsentBasis;
};

/** What the UI needs, derived from the record. */
export type ConsentState = {
  ask: boolean;
  /** Whether analytics may run. */
  analytics: boolean;
  /** Only when re-asking: which of the two permitted re-asks, for the banner's line. */
  reason?: "expired" | "version";
};

/** No record, or one we could not trust. Analytics off, and we ask. */
const ABSENT: ConsentState = { ask: true, analytics: false };

/**
 * Parse a stored record. Never throws, since a throw here is a page that does
 * not render: a hand-edited, truncated or legacy cookie reads as absent, and
 * **absence is never consent.**
 */
export function parseConsent(raw: string | null | undefined): ConsentRecord | null {
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as Partial<ConsentRecord>;

  // `analytics` especially: a truthy non-boolean ("false") must not read as consent.
  if (typeof record.version !== "string") return null;
  if (typeof record.timestamp !== "string") return null;
  if (typeof record.analytics !== "boolean") return null;
  if (record.basis !== "explicit" && record.basis !== "signal") return null;

  // An unreadable timestamp cannot age out, so it is no better than none.
  if (Number.isNaN(Date.parse(record.timestamp))) return null;

  return {
    version: record.version,
    timestamp: record.timestamp,
    analytics: record.analytics,
    basis: record.basis,
  };
}

/** Turn a raw cookie value into what the UI should do. */
export function readConsentState(
  raw: string | null | undefined,
  now: Date = new Date(),
): ConsentState {
  const record = parseConsent(raw);
  if (!record) return ABSENT;

  // Checked as well as the cookie's Max-Age, which a moved clock can outlive.
  const ageDays = (now.getTime() - Date.parse(record.timestamp)) / 86_400_000;
  if (ageDays >= CONSENT_MAX_AGE_DAYS) {
    return { ask: true, analytics: false, reason: "expired" };
  }

  // A material change since they chose: the old answer must not keep analytics
  // on against a notice they never saw.
  if (record.version !== CONSENT_VERSION) {
    return { ask: true, analytics: false, reason: "version" };
  }

  return { ask: false, analytics: record.analytics };
}

/**
 * Whether the browser sent Do Not Track or Global Privacy Control. Honoured as
 * a decline without showing the banner: asking after a no is the nagging the
 * deck rules out (Legal §6, the privacy-preserving default). Server-safe.
 */
export function hasOptOutSignal(): boolean {
  if (typeof navigator === "undefined") return false;

  const nav = navigator as Navigator & {
    globalPrivacyControl?: boolean;
    doNotTrack?: string | null;
    msDoNotTrack?: string | null;
  };

  if (nav.globalPrivacyControl === true) return true;

  // msDoNotTrack is old IE/Edge; "unspecified" and null are not a signal.
  const dnt =
    nav.doNotTrack ??
    nav.msDoNotTrack ??
    (typeof window !== "undefined"
      ? (window as Window & { doNotTrack?: string | null }).doNotTrack
      : null);

  return dnt === "1" || dnt === "yes";
}

/** Build a record for a choice made now. */
export function buildConsentRecord(
  analytics: boolean,
  basis: ConsentBasis = "explicit",
  now: Date = new Date(),
): ConsentRecord {
  return {
    version: CONSENT_VERSION,
    timestamp: now.toISOString(),
    analytics,
    basis,
  };
}

/**
 * Serialise a `document.cookie` assignment. Attributes per deck §10, and NOT
 * `httpOnly`, since the client reads it. `Secure` is left off on plain-HTTP
 * loopback only: Safari drops a Secure cookie on http://localhost, which would
 * break local dev and the WebKit e2e project.
 */
export function serialiseConsentCookie(
  record: ConsentRecord,
  { secure = true }: { secure?: boolean } = {},
): string {
  const value = encodeURIComponent(JSON.stringify(record));
  const maxAge = CONSENT_MAX_AGE_DAYS * 86_400;

  const parts = [`${CONSENT_COOKIE}=${value}`, "Path=/", `Max-Age=${maxAge}`, "SameSite=Lax"];
  if (secure) parts.push("Secure");

  return parts.join("; ");
}

/** Read our cookie out of a `document.cookie` string. */
export function readConsentCookie(cookieString: string): string | null {
  // Only the FIRST "=" separates name from value: ours is percent-encoded JSON.
  for (const part of cookieString.split(";")) {
    const entry = part.trim();
    const eq = entry.indexOf("=");
    if (eq === -1) continue;
    if (entry.slice(0, eq) !== CONSENT_COOKIE) continue;
    try {
      return decodeURIComponent(entry.slice(eq + 1));
    } catch {
      // A malformed percent-escape: unreadable is absent, absent is decline.
      return null;
    }
  }
  return null;
}
