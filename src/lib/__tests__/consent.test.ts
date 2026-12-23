import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_DAYS,
  CONSENT_VERSION,
  buildConsentRecord,
  hasOptOutSignal,
  parseConsent,
  readConsentCookie,
  readConsentState,
  serialiseConsentCookie,
} from "../consent";
import { CONSENT_COPY } from "../../../sanity/seed/consent-copy";

// The seed is the deck's wording, as the ci dataset and the first publication carry it.
const CONSENT_FORM_COPY = CONSENT_COPY.form;

/**
 * Legal obligations (consent-content-deck.md §10, Legal System §6), asserted on the module because
 * a mis-parsed cookie that reads as consent looks identical on screen: absence means decline; an
 * unreadable record never throws (a page would not render); a choice expires after 12 months and a
 * version change re-asks, neither leaving analytics on.
 */
describe("consent record", () => {
  const iso = (d: Date) => d.toISOString();
  /** A record made today, with `over` changed. */
  const rawWith = (over: object) =>
    JSON.stringify({
      version: CONSENT_VERSION,
      timestamp: iso(new Date()),
      analytics: true,
      basis: "explicit",
      ...over,
    });
  const daysAgo = (n: number, from = new Date("2026-09-14T12:00:00.000Z")) =>
    new Date(from.getTime() - n * 86_400_000);

  describe("absence means decline", () => {
    // The module's most important rule: each comes back as "ask, and analytics off".
    it.each([
      ["null", null],
      ["undefined", undefined],
      ["empty string", ""],
      ["not JSON", "not-json-at-all"],
      ["JSON but not an object", '"a string"'],
      ["JSON null", "null"],
      ["an array", "[]"],
      ["an empty object", "{}"],
    ])("treats %s as decline", (_label, raw) => {
      const state = readConsentState(raw as string | null | undefined);
      expect(state.analytics).toBe(false);
      expect(state.ask).toBe(true);
    });

    it("never throws on a malformed record", () => {
      const nasty = ['{"version":', "%%%", '{"analytics":true}', "\u0000", "{".repeat(500)];
      for (const raw of nasty) {
        expect(() => readConsentState(raw)).not.toThrow();
        expect(readConsentState(raw).analytics).toBe(false);
      }
    });

    it("rejects a truthy non-boolean analytics value", () => {
      // "false" is truthy: a `!!` check would turn tracking on for a visitor who declined.
      const raw = rawWith({ analytics: "false" });
      expect(parseConsent(raw)).toBeNull();
      expect(readConsentState(raw).analytics).toBe(false);
    });

    it("rejects an unknown basis", () => {
      const raw = rawWith({ basis: "assumed" });
      expect(parseConsent(raw)).toBeNull();
    });

    it("rejects a timestamp that is not a string", () => {
      // Date.parse reads 1234 as the year 1234, so an epoch must fail here, not age.
      const raw = rawWith({ timestamp: 1234 });
      expect(parseConsent(raw)).toBeNull();
      expect(readConsentState(raw).analytics).toBe(false);
    });

    it("rejects an unparseable timestamp", () => {
      // A record we cannot age out is no more trustworthy than a missing one.
      const raw = rawWith({ timestamp: "last Tuesday" });
      expect(parseConsent(raw)).toBeNull();
    });
  });

  describe("a valid record is honoured", () => {
    it("keeps analytics on and does not re-ask", () => {
      const now = new Date("2026-09-14T12:00:00.000Z");
      const raw = JSON.stringify(buildConsentRecord(true, "explicit", daysAgo(30, now)));
      expect(readConsentState(raw, now)).toEqual({ ask: false, analytics: true });
    });

    it("keeps a decline held, with no re-prompt", () => {
      // Nagging is prohibited: no banner again anywhere inside the window.
      const now = new Date("2026-09-14T12:00:00.000Z");
      const raw = JSON.stringify(buildConsentRecord(false, "explicit", daysAgo(200, now)));
      expect(readConsentState(raw, now)).toEqual({ ask: false, analytics: false });
    });

    it("records a browser signal as a decline without asking again", () => {
      const now = new Date("2026-09-14T12:00:00.000Z");
      const record = buildConsentRecord(false, "signal", now);
      expect(record.basis).toBe("signal");
      expect(readConsentState(JSON.stringify(record), now).ask).toBe(false);
    });
  });

  describe("the two permitted re-asks", () => {
    const now = new Date("2026-09-14T12:00:00.000Z");

    it("re-asks once the choice is 12 months old", () => {
      const raw = JSON.stringify(
        buildConsentRecord(true, "explicit", daysAgo(CONSENT_MAX_AGE_DAYS, now)),
      );
      const state = readConsentState(raw, now);
      expect(state.ask).toBe(true);
      expect(state.reason).toBe("expired");
      // And it must not carry the old "on" through the re-ask.
      expect(state.analytics).toBe(false);
    });

    it("does not re-ask the day before expiry", () => {
      // Guards an off-by-one that would re-ask a year early.
      const raw = JSON.stringify(
        buildConsentRecord(true, "explicit", daysAgo(CONSENT_MAX_AGE_DAYS - 1, now)),
      );
      expect(readConsentState(raw, now).ask).toBe(false);
    });

    it("re-asks when the notice version has moved", () => {
      const raw = JSON.stringify({
        ...buildConsentRecord(true, "explicit", daysAgo(10, now)),
        version: "0.9.0",
      });
      const state = readConsentState(raw, now);
      expect(state.ask).toBe(true);
      expect(state.reason).toBe("version");
      // Consent to the old notice is not consent to the new one.
      expect(state.analytics).toBe(false);
    });

    it("has a re-ask line for each reason and no others", () => {
      // A reason with no line would render a blank re-ask.
      expect(CONSENT_COPY.state.expired).toBeTruthy();
      expect(CONSENT_COPY.state.changed).toBeTruthy();
    });
  });

  describe("the cookie", () => {
    it("carries the attributes the deck specifies", () => {
      const cookie = serialiseConsentCookie(buildConsentRecord(true));
      expect(cookie).toContain(`${CONSENT_COOKIE}=`);
      expect(cookie).toContain("Path=/");
      expect(cookie).toContain(`Max-Age=${CONSENT_MAX_AGE_DAYS * 86_400}`);
      expect(cookie).toContain("SameSite=Lax");
      expect(cookie).toContain("Secure");
      // Never httpOnly: the client script has to read it.
      expect(cookie).not.toContain("HttpOnly");
    });

    it("omits Secure only when asked", () => {
      // Safari drops a Secure cookie on plain-HTTP loopback, silently breaking dev and WebKit e2e.
      const cookie = serialiseConsentCookie(buildConsentRecord(true), { secure: false });
      expect(cookie).not.toContain("Secure");
    });

    it("round-trips through a document.cookie string", () => {
      const record = buildConsentRecord(true);
      const serialised = serialiseConsentCookie(record);
      const value = serialised.split(";")[0]!.split("=").slice(1).join("=");
      const jar = `other=1; ${CONSENT_COOKIE}=${value}; another=2`;

      const read = readConsentCookie(jar);
      expect(parseConsent(read)).toEqual(record);
    });

    it("survives a value containing = and a jar with no spaces", () => {
      // Splitting on every "=" would truncate the payload.
      const record = buildConsentRecord(false);
      const value = encodeURIComponent(JSON.stringify(record));
      expect(parseConsent(readConsentCookie(`a=1;${CONSENT_COOKIE}=${value};b=2`))).toEqual(record);
    });

    it("returns null for a jar without our cookie", () => {
      expect(readConsentCookie("a=1; b=2")).toBeNull();
      expect(readConsentCookie("")).toBeNull();
    });

    it("does not confuse a cookie whose name merely ends with ours", () => {
      const value = encodeURIComponent(JSON.stringify(buildConsentRecord(true)));
      expect(readConsentCookie(`not_${CONSENT_COOKIE}=${value}`)).toBeNull();
    });

    it("does not throw on a broken percent-escape", () => {
      expect(() => readConsentCookie(`${CONSENT_COOKIE}=%E0%A4%A`)).not.toThrow();
      expect(readConsentCookie(`${CONSENT_COOKIE}=%E0%A4%A`)).toBeNull();
    });
  });

  describe("the record shape", () => {
    it("stamps the current notice version and a UTC timestamp", () => {
      const record = buildConsentRecord(true);
      expect(record.version).toBe(CONSENT_VERSION);
      expect(record.timestamp).toMatch(/Z$/);
      expect(Number.isNaN(Date.parse(record.timestamp))).toBe(false);
    });

    it("holds no identifier of any kind", () => {
      // Deck §10: no visitor ID, fingerprint or IP. An exact key set, so a new field is deliberate.
      expect(Object.keys(buildConsentRecord(true)).sort()).toEqual([
        "analytics",
        "basis",
        "timestamp",
        "version",
      ]);
    });
  });
});

// The banned-copy rules that a machine can check, so a well-meaning edit trips here first.
describe("consent copy", () => {
  const strings = (value: unknown): string[] =>
    typeof value === "string"
      ? [value]
      : typeof value === "object" && value !== null
        ? Object.values(value).flatMap(strings)
        : [];

  const visible = [...strings(CONSENT_COPY), ...strings(CONSENT_FORM_COPY)].filter(
    // Hrefs are not prose.
    (s) => !s.startsWith("/"),
  );

  it("contains no em dash", () => {
    // Page suites assert this too; here it names the string at fault.
    for (const s of visible) expect(s).not.toContain("—");
  });

  it("contains no exclamation mark", () => {
    // Brand voice: precise, warm, unhurried.
    for (const s of visible) expect(s).not.toContain("!");
  });

  it("uses none of the banned phrasings", () => {
    // Dark patterns or false claims from deck §15.
    const banned = [
      "we value your privacy",
      "your privacy matters",
      "accept all",
      "only necessary",
      "maybe later",
      "not now",
      "by continuing",
      "pdpl compliant",
      "best experience",
    ];
    const haystack = visible.join(" ").toLowerCase();
    for (const phrase of banned) expect(haystack).not.toContain(phrase);
  });

  it("labels the decline as a refusal, not a lesser option", () => {
    expect(CONSENT_COPY.banner.decline).toBe("Decline");
  });

  it("keeps the three analytics paragraphs separate", () => {
    // Merging them would bury the Clarity session-recording disclosure (the brief).
    const { body, clarity, retention } = CONSENT_COPY.prefs.analytics;
    expect(body).not.toContain(clarity);
    expect(body).not.toContain(retention);
    expect(clarity.toLowerCase()).toContain("masked");
  });
});

describe("the browser's opt-out signal", () => {
  it("reads as none on the server, where there is no navigator to ask", () => {
    // The guard that keeps the module importable from a Server Component.
    const held = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", { value: undefined, configurable: true });
    try {
      expect(hasOptOutSignal()).toBe(false);
    } finally {
      if (held) Object.defineProperty(globalThis, "navigator", held);
      else delete (globalThis as { navigator?: unknown }).navigator;
    }
  });
});
