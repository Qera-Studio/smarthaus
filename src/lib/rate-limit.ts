import { createHmac, randomBytes } from "node:crypto";

/**
 * A token bucket per key: `capacity` sends, refilling evenly over `windowMs`.
 * Security System §11 makes a ceiling on every public endpoint a Floor item.
 *
 * ponytail: in memory, per server instance. Each Worker isolate keeps its own
 * buckets, so N warm isolates allow N times the ceiling (§11 says as much, at
 * L2). It is the first layer, not the only one: for enquiries,
 * sharedLimitAllows below is the ceiling every isolate shares.
 *
 * It cannot fail open (§18): there is no store to be unreachable, and a full
 * map evicts the least recently used key rather than refusing to track more.
 */
export type Verdict = { ok: true } | { ok: false; retryAfterMs: number };

export type LimiterOptions = {
  capacity: number;
  windowMs: number;
  /** Injectable for tests. */
  now?: () => number;
  /** Keys kept at most; the least recently used is dropped past this. */
  maxKeys?: number;
};

export function createLimiter({
  capacity,
  windowMs,
  // Read on every take, not captured: `now = Date.now` kept the function
  // that existed when the module loaded, so a test could not hold the clock
  // (2026-12-12).
  now = () => Date.now(),
  maxKeys = 10_000,
}: LimiterOptions) {
  if (!(capacity >= 1) || !(windowMs > 0)) {
    throw new Error("createLimiter needs capacity >= 1 and windowMs > 0");
  }
  const buckets = new Map<string, { tokens: number; at: number }>();
  const perMs = capacity / windowMs;

  return {
    take(key: string): Verdict {
      const t = now();
      const previous = buckets.get(key);
      // A clock that steps backwards refills nothing rather than going negative.
      const elapsed = previous ? Math.max(0, t - previous.at) : 0;
      const tokens = previous ? Math.min(capacity, previous.tokens + elapsed * perMs) : capacity;

      // Re-inserted on every touch, so Map order is least recently used first.
      buckets.delete(key);
      if (tokens < 1) {
        buckets.set(key, { tokens, at: t });
        return { ok: false, retryAfterMs: Math.ceil((1 - tokens) / perMs) };
      }
      buckets.set(key, { tokens: tokens - 1, at: t });
      while (buckets.size > maxKeys) buckets.delete(buckets.keys().next().value!);
      return { ok: true };
    },
    /** How many keys are tracked. For tests. */
    get size() {
      return buckets.size;
    },
  };
}

/**
 * The client's IP, as a keyed hash. cf-connecting-ip first: Cloudflare sets it
 * to the connecting client and overwrites any a visitor sends, while it only
 * appends to x-forwarded-for, whose first hop a visitor can then write. Then
 * that first hop (what a local server sees, and what e2e sets), then
 * x-real-ip, then "unknown".
 *
 * Keyed with a random per-process secret, not a plain hash: an IPv4 address
 * has only 2^32 values, so a plain SHA-256 is reversible by brute force. The
 * raw address is never stored or logged. Clients with no address at all share
 * the one "unknown" bucket, which throttles them together rather than not at
 * all.
 */
const SECRET = randomBytes(32);

export function clientKey(headers: Pick<Headers, "get">): string {
  return createHmac("sha256", SECRET).update(clientIp(headers)).digest("hex");
}

/** The address itself, for a limit every instance shares, which keys it with a secret of its own. */
export function clientIp(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    forwarded ||
    headers.get("x-real-ip")?.trim() ||
    "unknown"
  ).toLowerCase();
}

/**
 * Enquiry sends: five per client, refilling one every two minutes. A person
 * sends one enquiry, maybe two after a correction; five in ten minutes is
 * already a script. Shared by both forms, since both deliver to one inbox.
 */
export const enquiryLimiter = createLimiter({ capacity: 5, windowMs: 10 * 60_000 });

/** Cloudflare's rate-limit binding (wrangler.jsonc, "ratelimits"). */
type RateLimitBinding = { limit(options: { key: string }): Promise<{ success: boolean }> };

/**
 * Where OpenNext keeps each request's Cloudflare context, the bindings among
 * it: what its own getCloudflareContext() reads. Read directly, since the
 * package is ESM only and nothing else here needs it. A test pins the symbol
 * to the installed version.
 */
export const CLOUDFLARE_CONTEXT = Symbol.for("__cloudflare-context__");

/**
 * Enquiry sends, the ceiling every isolate shares: ten a minute per address at
 * each Cloudflare location (FORM_LIMIT in wrangler.jsonc; the runbook is
 * docs/runbooks/rate-limit.md). Off the Worker (next dev, and next start under
 * e2e) there is no binding, and the in-memory limit stands alone. Keyed on the
 * address itself: the key goes only to Cloudflare, which has the address
 * already.
 *
 * ponytail: a binding that errors lets the send through to the in-memory
 * limit, which still holds. Refusing every lead while Cloudflare's counter is
 * down would cost more than the burst it might have stopped.
 */
export async function sharedLimitAllows(headers: Pick<Headers, "get">): Promise<boolean> {
  const context = (globalThis as { [CLOUDFLARE_CONTEXT]?: { env?: Record<string, unknown> } })[
    CLOUDFLARE_CONTEXT
  ];
  const binding = context?.env?.FORM_LIMIT as RateLimitBinding | undefined;
  if (!binding) return true;
  try {
    return (await binding.limit({ key: clientIp(headers) })).success;
  } catch (error) {
    console.warn(JSON.stringify({ event: "rate-limit-binding", error: String(error) }));
    return true;
  }
}
