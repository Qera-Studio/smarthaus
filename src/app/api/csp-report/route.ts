import { clientKey, readCapped } from "../../../lib/rate-limit";
import {
  createDeduper,
  MAX_REPORT_BYTES,
  parseReport,
  reportLimiter,
} from "../../../lib/csp-report";

/**
 * CSP violation reports, from the enforced policy and the report-only Trusted
 * Types one (next.config.ts). Unauthenticated, so bounded on every axis:
 * rate-limited per client, capped in size, schema-checked, each distinct
 * violation logged once an hour. It echoes nothing: 204, or a bare status.
 */
const firstSighting = createDeduper();

export async function POST(request: Request): Promise<Response> {
  if (!reportLimiter.take(clientKey(request.headers)).ok) {
    return new Response(null, { status: 429 });
  }

  const raw = await readCapped(request, MAX_REPORT_BYTES);
  if (!raw) return new Response(null, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }

  const violations = parseReport(request.headers.get("content-type") ?? "", body);
  if (violations === null) return new Response(null, { status: 400 });

  for (const violation of violations) {
    if (firstSighting(violation)) {
      // One structured line, so the platform's log search can filter on it.
      console.info(JSON.stringify({ event: "csp-violation", ...violation }));
    }
  }
  return new Response(null, { status: 204 });
}
