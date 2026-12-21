/**
 * @jest-environment node
 */

// The enquiry rate limit: a token bucket per client (Security System §11).
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  CLOUDFLARE_CONTEXT,
  clientKey,
  createLimiter,
  enquiryLimiter,
  readCapped,
  sharedLimitAllows,
} from "../rate-limit";

function clock(start = 1_000_000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
    set: (ms: number) => {
      t = ms;
    },
  };
}

/** A limiter on a clock the test holds. */
function limited(options: { capacity: number; windowMs: number; maxKeys?: number }) {
  const c = clock();
  return { c, limiter: createLimiter({ ...options, now: c.now }) };
}

describe("createLimiter", () => {
  it("allows up to capacity at once, then refuses", () => {
    const { limiter } = limited({ capacity: 3, windowMs: 60_000 });
    expect([1, 2, 3].map(() => limiter.take("a").ok)).toEqual([true, true, true]);
    expect(limiter.take("a").ok).toBe(false);
  });

  it("says how long until the next token when it refuses", () => {
    const { c, limiter } = limited({ capacity: 5, windowMs: 10 * 60_000 });
    for (let i = 0; i < 5; i += 1) limiter.take("a");
    // One token every two minutes.
    expect(limiter.take("a")).toEqual({ ok: false, retryAfterMs: 120_000 });
    c.advance(30_000);
    expect(limiter.take("a")).toEqual({ ok: false, retryAfterMs: 90_000 });
  });

  it("refills evenly: one token per windowMs / capacity", () => {
    const { c, limiter } = limited({ capacity: 5, windowMs: 10 * 60_000 });
    for (let i = 0; i < 5; i += 1) limiter.take("a");
    c.advance(119_999);
    expect(limiter.take("a").ok).toBe(false);
    c.advance(2);
    expect(limiter.take("a").ok).toBe(true);
    expect(limiter.take("a").ok).toBe(false);
  });

  it("keeps a partial refill: half a token is still a refusal, and says how long is left", () => {
    const { c, limiter } = limited({ capacity: 1, windowMs: 120_000 });
    limiter.take("a");
    c.advance(60_000);
    expect(limiter.take("a")).toEqual({ ok: false, retryAfterMs: 60_000 });
    c.advance(60_000);
    expect(limiter.take("a").ok).toBe(true);
  });

  it("never refills past capacity, however long it waits", () => {
    const { c, limiter } = limited({ capacity: 2, windowMs: 1000 });
    limiter.take("a");
    c.advance(1_000_000);
    expect([1, 2, 3].map(() => limiter.take("a").ok)).toEqual([true, true, false]);
  });

  it("keeps each key's bucket separate", () => {
    const { limiter } = limited({ capacity: 1, windowMs: 60_000 });
    expect(limiter.take("a").ok).toBe(true);
    expect(limiter.take("a").ok).toBe(false);
    expect(limiter.take("b").ok).toBe(true);
  });

  it("does not let refused attempts dig the bucket deeper", () => {
    // Hammering while refused must not push recovery further away.
    const { c, limiter } = limited({ capacity: 1, windowMs: 60_000 });
    limiter.take("a");
    for (let i = 0; i < 50; i += 1) limiter.take("a");
    c.advance(60_000);
    expect(limiter.take("a").ok).toBe(true);
  });

  it("refills nothing when the clock steps backwards, and does not go negative", () => {
    const { c, limiter } = limited({ capacity: 1, windowMs: 60_000 });
    limiter.take("a");
    c.advance(-30_000);
    const verdict = limiter.take("a");
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.retryAfterMs).toBe(60_000);
  });

  it("drops the least recently used key past maxKeys, so memory is bounded", () => {
    const { limiter } = limited({ capacity: 1, windowMs: 60_000, maxKeys: 3 });
    for (const key of ["a", "b", "c", "d"]) limiter.take(key);
    expect(limiter.size).toBe(3);
    // "a" was evicted, so it starts full again; "d" is still spent.
    expect(limiter.take("a").ok).toBe(true);
    expect(limiter.take("d").ok).toBe(false);
  });

  it("counts a touch as use, so an active key is not the one evicted", () => {
    const { limiter } = limited({ capacity: 2, windowMs: 60_000, maxKeys: 2 });
    limiter.take("a");
    limiter.take("b");
    limiter.take("a"); // a is now the most recent, and spent
    limiter.take("c"); // evicts b, not a
    expect(limiter.take("a").ok).toBe(false);
    expect(limiter.take("b").ok).toBe(true);
  });

  it("tracks a refused key too, so it cannot escape by being forgotten", () => {
    const { limiter } = limited({ capacity: 1, windowMs: 60_000, maxKeys: 5 });
    limiter.take("a");
    limiter.take("a");
    expect(limiter.size).toBe(1);
  });

  it.each([
    [0, 1000],
    [-1, 1000],
    [Number.NaN, 1000],
    [1, 0],
    [1, -5],
    [1, Number.NaN],
  ])("refuses to build with capacity %p and windowMs %p", (capacity, windowMs) => {
    expect(() => createLimiter({ capacity, windowMs })).toThrow(
      "createLimiter needs capacity >= 1 and windowMs > 0",
    );
  });

  it("uses the real clock by default", () => {
    const limiter = createLimiter({ capacity: 1, windowMs: 60_000 });
    expect(limiter.take("a").ok).toBe(true);
    expect(limiter.take("a").ok).toBe(false);
  });
});

describe("createLimiter's default clock", () => {
  it("reads Date.now on every take, so a test can hold it", async () => {
    // Captured at creation, a real pause refilled the bucket while the test held the clock, and
    // the CSP report test's 241st report passed under load (2026-12-12).
    const limiter = createLimiter({ capacity: 2, windowMs: 100 });
    const clock = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    try {
      expect([limiter.take("k").ok, limiter.take("k").ok]).toEqual([true, true]);
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(limiter.take("k").ok).toBe(false);
      clock.mockReturnValue(1_000_100);
      expect(limiter.take("k").ok).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });
});

describe("clientKey", () => {
  const key = (init: Record<string, string>) => clientKey(new Headers(init));
  const xff = (ip: string) => key({ "x-forwarded-for": ip });

  it("keys on cf-connecting-ip, which Cloudflare sets, over any x-forwarded-for", () => {
    // Cloudflare appends to x-forwarded-for, so its first hop is whatever the
    // visitor wrote there: keyed on it, each forged value would be a new bucket.
    const real = key({ "cf-connecting-ip": "203.0.113.7" });
    for (const forged of ["198.51.100.1", "198.51.100.2"])
      expect(key({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": forged })).toBe(real);
    expect(key({ "cf-connecting-ip": " 2001:DB8::1 " })).toBe(xff("2001:db8::1"));
  });

  it("falls back to x-forwarded-for when cf-connecting-ip is empty", () => {
    expect(key({ "cf-connecting-ip": " ", "x-forwarded-for": "203.0.113.7" })).toBe(
      xff("203.0.113.7"),
    );
  });

  it("keys on the first hop of x-forwarded-for", () => {
    expect(xff("203.0.113.7, 10.0.0.1, 10.0.0.2")).toBe(xff("203.0.113.7"));
  });

  it("ignores whitespace and case around the address", () => {
    expect(xff("  2001:DB8::1 , 10.0.0.1")).toBe(xff("2001:db8::1"));
  });

  it("gives different clients different keys", () => {
    expect(xff("203.0.113.7")).not.toBe(xff("203.0.113.8"));
  });

  it("falls back to x-real-ip when there is no x-forwarded-for", () => {
    expect(key({ "x-real-ip": "203.0.113.7" })).toBe(xff("203.0.113.7"));
  });

  it("falls back to x-real-ip when x-forwarded-for is empty", () => {
    expect(key({ "x-forwarded-for": " ", "x-real-ip": "203.0.113.7" })).toBe(
      key({ "x-real-ip": "203.0.113.7" }),
    );
  });

  it("puts clients with no address in one shared 'unknown' bucket", () => {
    expect(key({})).toBe(xff(""));
    expect(key({})).not.toBe(key({ "x-real-ip": "203.0.113.7" }));
  });

  it("never exposes the address: a 64-character keyed hash, not the IP or its plain SHA-256", () => {
    const value = xff("203.0.113.7");
    expect(value).toMatch(/^[0-9a-f]{64}$/);
    expect(value).not.toContain("203.0.113.7");
    // Not the plain SHA-256 of the address, which an attacker could precompute.
    const { createHash } = jest.requireActual<typeof import("node:crypto")>("node:crypto");
    expect(value).not.toBe(createHash("sha256").update("203.0.113.7").digest("hex"));
  });
});

describe("enquiryLimiter", () => {
  it("allows five sends from one client, then refuses the sixth", () => {
    const k = clientKey(new Headers({ "x-forwarded-for": "192.0.2.201" }));
    const verdicts = Array.from({ length: 6 }, () => enquiryLimiter.take(k).ok);
    expect(verdicts).toEqual([true, true, true, true, true, false]);
  });

  it("asks the refused client to wait about two minutes", () => {
    const k = clientKey(new Headers({ "x-forwarded-for": "192.0.2.202" }));
    for (let i = 0; i < 5; i += 1) enquiryLimiter.take(k);
    const verdict = enquiryLimiter.take(k);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.retryAfterMs).toBeGreaterThan(110_000);
      expect(verdict.retryAfterMs).toBeLessThanOrEqual(120_000);
    }
  });
});

describe("sharedLimitAllows, Cloudflare's ceiling for every isolate", () => {
  const world = globalThis as unknown as Record<symbol, unknown>;
  const visitor = new Headers({ "cf-connecting-ip": "203.0.113.7" });
  const binding = (limit: (o: { key: string }) => Promise<{ success: boolean }>) => {
    world[CLOUDFLARE_CONTEXT] = { env: { FORM_LIMIT: { limit } } };
  };

  afterEach(() => {
    delete world[CLOUDFLARE_CONTEXT];
    jest.restoreAllMocks();
  });

  it("allows every send off the Worker, where the in-memory limit stands alone", async () => {
    expect(await sharedLimitAllows(visitor)).toBe(true);
  });

  it("allows every send on a Worker deployed without the binding", async () => {
    world[CLOUDFLARE_CONTEXT] = { env: {} };
    expect(await sharedLimitAllows(visitor)).toBe(true);
  });

  it("answers as the binding answers, keyed on the visitor's address", async () => {
    const limit = jest.fn(async () => ({ success: false }));
    binding(limit);
    expect(await sharedLimitAllows(visitor)).toBe(false);
    expect(limit).toHaveBeenCalledWith({ key: "203.0.113.7" });
    limit.mockResolvedValueOnce({ success: true });
    expect(await sharedLimitAllows(visitor)).toBe(true);
  });

  it("lets a send through to the in-memory limit when the binding errors, and says so", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    binding(async () => {
      throw new Error("counter unavailable");
    });
    expect(await sharedLimitAllows(visitor)).toBe(true);
    expect(JSON.parse(warn.mock.calls[0]![0] as string)).toEqual({
      event: "rate-limit-binding",
      error: "Error: counter unavailable",
    });
    expect(warn.mock.calls[0]![0]).not.toContain("203.0.113.7");
  });

  // The symbol is OpenNext's, not ours: an upgrade that renames it would leave
  // the binding unread, and every send to the in-memory limit alone.
  it("reads the context where the installed OpenNext puts it", () => {
    const dist = path.join(process.cwd(), "node_modules/@opennextjs/cloudflare/dist");
    const declared = `Symbol.for("${CLOUDFLARE_CONTEXT.description}")`;
    expect(readFileSync(path.join(dist, "api/cloudflare-context.js"), "utf8")).toContain(declared);
    expect(readFileSync(path.join(dist, "cli/templates/init.js"), "utf8")).toContain(declared);
  });
});

describe("readCapped, the body up to a ceiling", () => {
  const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
    new Request("https://smarthaus.ae/api/x", {
      method: "POST",
      body,
      headers,
      duplex: "half",
    } as RequestInit);

  /** A chunked upload: no length declared, each pull counted. */
  function chunked(chunks: string[]) {
    const pulls = { count: 0, cancelled: false };
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        const next = chunks[pulls.count++];
        if (next === undefined) controller.close();
        else controller.enqueue(new TextEncoder().encode(next));
      },
      cancel() {
        pulls.cancelled = true;
      },
    });
    return { request: post(stream), pulls };
  }

  it("returns the bytes of a body at or under the cap", async () => {
    expect((await readCapped(post("hello"), 5))?.toString("utf8")).toBe("hello");
    expect((await readCapped(post("hell"), 5))?.toString("utf8")).toBe("hell");
  });

  it("returns nothing past the cap, counted in bytes, so Arabic counts double", async () => {
    expect(await readCapped(post("hello!"), 5)).toBeNull();
    expect(await readCapped(post("عربي"), 7)).toBeNull();
    expect((await readCapped(post("عربي"), 8))?.toString("utf8")).toBe("عربي");
  });

  it("refuses a declared length over the cap without reading a byte", async () => {
    const request = post("tiny", { "content-length": "4097" });
    expect(await readCapped(request, 4096)).toBeNull();
    expect(request.bodyUsed).toBe(false);
  });

  it("stops at the cap on a chunked upload that declares nothing, and cancels the rest", async () => {
    const { request, pulls } = chunked(["aaaa", "bbbb", "cccc", "dddd", "eeee"]);
    expect(request.headers.get("content-length")).toBeNull();
    expect(await readCapped(request, 6)).toBeNull();
    expect(pulls.count).toBeLessThan(5);
    expect(pulls.cancelled).toBe(true);
  });

  it("joins a chunked upload's pieces when it stays under the cap", async () => {
    const { request } = chunked(["ab", "cd", "ef"]);
    expect((await readCapped(request, 6))?.toString("utf8")).toBe("abcdef");
  });

  it("reads a request with no body as empty", async () => {
    expect((await readCapped(new Request("https://smarthaus.ae/api/x"), 10))?.length).toBe(0);
  });

  it("still refuses when the stream will not cancel", async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(8));
      },
      cancel() {
        throw new Error("will not");
      },
    });
    expect(await readCapped(post(stream), 4)).toBeNull();
  });
});
