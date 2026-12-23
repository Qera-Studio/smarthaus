import { z } from "zod";
import { createLimiter } from "./rate-limit";

/**
 * CSP violation reports, in both formats browsers send:
 *
 * - `application/reports+json` (Reporting API, Chromium, `report-to`): an array
 *   of `{ type: "csp-violation", body: {...} }`.
 * - `application/csp-report` (`report-uri`, Firefox, Safari): one
 *   `{ "csp-report": {...} }`.
 *
 * Each is reduced to four fields. URLs keep origin and path only: a query
 * string or fragment can carry personal data.
 */

export type Violation = {
  directive: string;
  blocked: string;
  document: string;
  disposition: "enforce" | "report";
};

/** Bytes. A real report is well under 2KB; anything near this is not one. */
export const MAX_REPORT_BYTES = 16 * 1024;

const text = z.string().max(2048);

/** One Reporting API report. */
const apiReport = z.object({
  type: z.string(),
  body: z
    .object({
      documentURL: text.optional(),
      blockedURL: text.optional(),
      effectiveDirective: text.optional(),
      disposition: z.enum(["enforce", "report"]).optional(),
    })
    .passthrough(),
});

/** A batch, as Chromium sends it: always an array. */
const reportingApi = z.array(apiReport).max(50);

const legacy = z.object({
  "csp-report": z
    .object({
      "document-uri": text.optional(),
      "blocked-uri": text.optional(),
      "effective-directive": text.optional(),
      "violated-directive": text.optional(),
      disposition: z.enum(["enforce", "report"]).optional(),
    })
    .passthrough(),
});

/** Origin and path, or the keyword a browser reports ("inline", "eval"). */
export function trimUrl(value: string | undefined): string {
  if (!value) return "unknown";
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    // Not a URL: a keyword like "inline" or "eval". Keep it, bounded.
    return value.slice(0, 64);
  }
}

/**
 * The violations in a request body, or null when it is not a CSP report. Only
 * csp-violation entries of a mixed Reporting API batch are kept.
 */
export function parseReport(contentType: string, body: unknown): Violation[] | null {
  const type = contentType.split(";")[0]!.trim().toLowerCase();
  const fromApi = (reports: z.infer<typeof apiReport>[]): Violation[] =>
    reports
      .filter((report) => report.type === "csp-violation")
      .map(({ body: b }) => ({
        directive: b.effectiveDirective ?? "unknown",
        blocked: trimUrl(b.blockedURL),
        document: trimUrl(b.documentURL),
        disposition: b.disposition ?? "enforce",
      }));

  if (type === "application/reports+json") {
    const parsed = reportingApi.safeParse(body);
    return parsed.success ? fromApi(parsed.data) : null;
  }
  if (type === "application/csp-report") {
    // Safari sends one Reporting API report under this legacy content type:
    // {"type":"csp-violation","body":{...}}, not {"csp-report":{...}}.
    const modern = apiReport.safeParse(body);
    if (modern.success) return fromApi([modern.data]);
    const parsed = legacy.safeParse(body);
    if (!parsed.success) return null;
    const r = parsed.data["csp-report"];
    return [
      {
        directive: r["effective-directive"] ?? r["violated-directive"] ?? "unknown",
        blocked: trimUrl(r["blocked-uri"]),
        document: trimUrl(r["document-uri"]),
        disposition: r.disposition ?? "enforce",
      },
    ];
  }
  return null;
}

/**
 * Each distinct violation is logged once an hour per server instance, so a new
 * one is not buried under thousands of the same from shared code.
 */
export function createDeduper({ windowMs = 60 * 60_000, now = Date.now, maxKeys = 1000 } = {}) {
  const seen = new Map<string, number>();
  return (violation: Violation): boolean => {
    const key = `${violation.disposition}|${violation.directive}|${violation.blocked}|${violation.document}`;
    const t = now();
    const last = seen.get(key);
    if (last !== undefined && t - last < windowMs) return false;
    seen.delete(key);
    seen.set(key, t);
    while (seen.size > maxKeys) seen.delete(seen.keys().next().value!);
    return true;
  };
}

/**
 * Reports per client a minute: generous for a browser, a wall for a flood.
 * Safari posts one report per violation, up to 68 for one homepage load once;
 * 240 is about four pages a minute, still a hard 4 a second per client.
 */
export const REPORTS_PER_MINUTE = 240;
export const reportLimiter = createLimiter({ capacity: REPORTS_PER_MINUTE, windowMs: 60_000 });
