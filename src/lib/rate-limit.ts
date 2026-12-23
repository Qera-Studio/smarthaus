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
  // Read on every take, not captured as `now = Date.now`, so a test can hold the clock.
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
 * The client's IP, as a keyed hash. cf-connecting-ip first: Cloudflare
 * overwrites any a visitor sends, but only appends to x-forwarded-for, whose
 * first hop a visitor can write. Then that first hop (local servers, e2e),
 * x-real-ip, and "unknown", one bucket that throttles address-less clients
 * together.
 *
 * Keyed with a random per-process secret: an IPv4 address has 2^32 values, so a
 * plain SHA-256 is reversible by brute force. The raw address is never stored
 * or logged.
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
 * Enquiry sends: five per client, one back every two minutes. A person sends
 * one or two; five in ten minutes is a script. Shared by every form (one inbox).
 */
export const enquiryLimiter = createLimiter({ capacity: 5, windowMs: 10 * 60_000 });

/** Cloudflare's rate-limit binding (wrangler.jsonc, "ratelimits"). */
type RateLimitBinding = { limit(options: { key: string }): Promise<{ success: boolean }> };

/**
 * Where OpenNext keeps each request's Cloudflare context, as its own
 * getCloudflareContext() reads it; read directly, since the package is ESM only.
 * A test pins the symbol to the installed version.
 */
export const CLOUDFLARE_CONTEXT = Symbol.for("__cloudflare-context__");

/**
 * Enquiry sends, the ceiling every isolate shares: ten a minute per address per
 * Cloudflare location (FORM_LIMIT in wrangler.jsonc; docs/runbooks/rate-limit.md).
 * Off the Worker there is no binding, and the in-memory limit stands alone.
 * Keyed on the raw address, which goes only to Cloudflare, which has it already.
 *
 * A binding that errors refuses (Security System §18: a limiter that cannot
 * count does not allow). The action logs it on the line the lead-delivery
 * Monitor watches, and the visitor gets the WhatsApp fallback with their typing.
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
    // Named, so the log says which part failed. The address is not in it.
    throw new Error(`rate-limit binding failed: ${String(error)}`);
  }
}

/**
 * A request's body as bytes, or null once it passes `maxBytes`. Read a chunk
 * at a time and dropped at the cap, so no caller can make a route hold more,
 * whatever length it declares: a chunked upload declares none.
 */
export async function readCapped(request: Request, maxBytes: number): Promise<Buffer | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = reader ? await reader.read() : { done: true as const };
    if (done) return Buffer.concat(chunks);
    size += value.byteLength;
    if (size > maxBytes) {
      await reader!.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
}
