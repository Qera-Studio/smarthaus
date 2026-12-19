/**
 * @jest-environment node
 */

// /_next/image on the Worker (checklist 84): the headers OpenNext leaves off,
// and the edge cache that keeps a resized picture from being made again for
// every visitor.
import {
  IMMUTABLE,
  PUBLIC_ASSET,
  imageCacheControl,
  imageCacheKey,
  withImageCache,
  withImageHeaders,
  type EdgeCache,
  type Handler,
} from "../image-cache";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ORIGIN = "https://smarthaus.ae";
const SANITY =
  "https://cdn.sanity.io/images/nqc5m5ls/production/54c3235b837bc605b931890ad9c78c4957360506-2000x1125.jpg";
const WEBP = "image/avif,image/webp,*/*";

function imageUrl(source: string, extra = ""): string {
  return `${ORIGIN}/_next/image?url=${encodeURIComponent(source)}&w=640&q=75${extra}`;
}

function request(url: string, init: RequestInit = {}): Request {
  return new Request(url, { headers: { Accept: WEBP }, ...init });
}

function picture(status = 200, headers: Record<string, string> = {}): Response {
  return new Response(status === 200 ? "picture bytes" : "refused", {
    status,
    headers: { "Content-Type": "image/webp", Vary: "Accept", ...headers },
  });
}

/** A Cache API stand-in that remembers by key URL, as caches.default does. */
function memoryCache() {
  const store = new Map<string, Response>();
  const cache: EdgeCache = {
    match: jest.fn(async (key: Request) => store.get(key.url)?.clone()),
    put: jest.fn(async (key: Request, response: Response) => {
      store.set(key.url, response);
    }),
  };
  return { cache, store };
}

function harness(answer: () => Response = () => picture()) {
  const upstream = jest.fn(async () => answer());
  const handler: Handler<{ name: string }> = { fetch: upstream };
  const { cache, store } = memoryCache();
  const waits: Promise<unknown>[] = [];
  const ctx = { waitUntil: jest.fn((promise: Promise<unknown>) => void waits.push(promise)) };
  const worker = withImageCache(handler, () => cache);
  const env = { name: "env" };
  const serve = async (req: Request) => {
    const response = await worker.fetch(req, env, ctx);
    await Promise.all(waits.splice(0));
    return response;
  };
  return { upstream, cache, store, ctx, env, serve, worker };
}

describe("imageCacheControl", () => {
  it("keeps a Sanity picture a year, since its address is a hash of the file", () => {
    expect(imageCacheControl(SANITY)).toBe(IMMUTABLE);
  });

  it("keeps Next's own fingerprinted media a year, as OpenNext already does", () => {
    expect(imageCacheControl("/_next/static/media/manrope.0a1b2c.woff2")).toBe(IMMUTABLE);
  });

  it("keeps a public/ picture a day, since its name stays when it changes", () => {
    expect(imageCacheControl("/contact-dubai-skyline.jpg")).toBe(PUBLIC_ASSET);
    expect(imageCacheControl("/hero/process/1.2.jpg")).toBe(PUBLIC_ASSET);
  });

  it("sets nothing for a source it does not know", () => {
    expect(imageCacheControl("https://example.com/a.jpg")).toBeNull();
    expect(imageCacheControl("//example.com/a.jpg")).toBeNull();
    expect(imageCacheControl("")).toBeNull();
  });

  it("does not take another Sanity-looking host for Sanity", () => {
    expect(imageCacheControl("https://cdn.sanity.io.example.com/images/a.jpg")).toBeNull();
  });

  it("uses Next's immutable value, character for character", () => {
    expect(IMMUTABLE).toBe("public, max-age=31536000, immutable");
  });
});

describe("withImageHeaders", () => {
  it("adds Cache-Control, nosniff and CORP to a 200", () => {
    const response = withImageHeaders(picture(), SANITY);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(IMMUTABLE);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
  });

  it("replaces whatever Cache-Control OpenNext sent", () => {
    const response = withImageHeaders(
      picture(200, { "Cache-Control": "public, max-age=0, must-revalidate" }),
      "/contact-dubai-skyline.jpg",
    );
    expect(response.headers.get("Cache-Control")).toBe(PUBLIC_ASSET);
  });

  it("keeps the headers it does not set, and the body", async () => {
    const response = withImageHeaders(picture(200, { ETag: '"abc"' }), SANITY);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("ETag")).toBe('"abc"');
    expect(response.headers.get("Vary")).toBe("Accept");
    expect(await response.text()).toBe("picture bytes");
  });

  it("leaves Cache-Control as it came for an unknown source, but still adds nosniff", () => {
    const response = withImageHeaders(
      picture(200, { "Cache-Control": "no-store" }),
      "https://x.test/a.jpg",
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it.each([400, 404, 504])("returns a %i untouched", (status) => {
    const original = picture(status);
    expect(withImageHeaders(original, SANITY)).toBe(original);
    expect(original.headers.get("Cache-Control")).toBeNull();
  });
});

describe("imageCacheKey", () => {
  it("is the picture, its width, its quality and the formats the browser takes", () => {
    const key = imageCacheKey(request(imageUrl(SANITY)))!;
    const url = new URL(key.url);
    expect(url.origin).toBe(ORIGIN);
    expect(url.pathname).toBe("/_next/image");
    expect(url.searchParams.get("url")).toBe(SANITY);
    expect(url.searchParams.get("w")).toBe("640");
    expect(url.searchParams.get("q")).toBe("75");
    expect(url.searchParams.get("f")).toBe("image/avif,image/webp");
  });

  it("drops other parameters, so they cannot make new entries", () => {
    const plain = imageCacheKey(request(imageUrl(SANITY)))!;
    const padded = imageCacheKey(request(imageUrl(SANITY, "&x=1&cachebust=2")))!;
    expect(padded.url).toBe(plain.url);
  });

  it("does not depend on the order of the parameters", () => {
    const reordered = `${ORIGIN}/_next/image?q=75&w=640&url=${encodeURIComponent(SANITY)}`;
    expect(imageCacheKey(request(reordered))!.url).toBe(
      imageCacheKey(request(imageUrl(SANITY)))!.url,
    );
  });

  it("tells WebP from no WebP, since the Cache API ignores Vary", () => {
    const webp = imageCacheKey(
      request(imageUrl(SANITY), { headers: { Accept: "image/webp,*/*" } }),
    )!;
    const none = imageCacheKey(
      request(imageUrl(SANITY), { headers: { Accept: "image/png,*/*" } }),
    )!;
    expect(new URL(webp.url).searchParams.get("f")).toBe("image/webp");
    expect(new URL(none.url).searchParams.get("f")).toBe("original");
    expect(webp.url).not.toBe(none.url);
  });

  // OpenNext's check is case-sensitive, so IMAGE/WEBP gets the original JPEG
  // from it. A key that read it as WebP would keep that JPEG under the WebP
  // key, for every browser at that location (Compliance, 2026-12-14).
  it("reads Accept as OpenNext does, case and all", () => {
    const upper = imageCacheKey(request(imageUrl(SANITY), { headers: { Accept: "IMAGE/WEBP" } }))!;
    expect(new URL(upper.url).searchParams.get("f")).toBe("original");
  });

  it("reads no Accept at all as the original", () => {
    const bare = imageCacheKey(new Request(imageUrl(SANITY)))!;
    expect(new URL(bare.url).searchParams.get("f")).toBe("original");
  });

  it("is a GET for its own address", () => {
    expect(imageCacheKey(request(imageUrl(SANITY)))!.method).toBe("GET");
  });

  it.each([
    ["no url", `${ORIGIN}/_next/image?w=640&q=75`],
    ["no width", `${ORIGIN}/_next/image?url=%2Fa.jpg&q=75`],
    ["no quality", `${ORIGIN}/_next/image?url=%2Fa.jpg&w=640`],
    ["two widths", `${ORIGIN}/_next/image?url=%2Fa.jpg&w=640&w=750&q=75`],
    ["two pictures", `${ORIGIN}/_next/image?url=%2Fa.jpg&url=%2Fb.jpg&w=640&q=75`],
  ])("is null with %s, so OpenNext's refusal is never stood in for", (_case, url) => {
    expect(imageCacheKey(request(url))).toBeNull();
  });

  it.each(["POST", "HEAD"])("is null for a %s", (method) => {
    expect(imageCacheKey(request(imageUrl(SANITY), { method }))).toBeNull();
  });
});

describe("withImageCache", () => {
  it("passes every other address straight to OpenNext, untouched", async () => {
    const { upstream, cache, ctx, env, worker } = harness(() => new Response("page"));
    const page = new Request(`${ORIGIN}/solutions/cameras`);
    const response = await worker.fetch(page, env, ctx);
    expect(await response.text()).toBe("page");
    expect(response.headers.get("X-Content-Type-Options")).toBeNull();
    expect(upstream).toHaveBeenCalledWith(page, env, ctx);
    expect(cache.match).not.toHaveBeenCalled();
    expect(ctx.waitUntil).not.toHaveBeenCalled();
  });

  it("does not take an address that only starts like the image path", async () => {
    const { cache, worker, env, ctx } = harness(() => new Response("page"));
    await worker.fetch(new Request(`${ORIGIN}/_next/image-gallery`), env, ctx);
    expect(cache.match).not.toHaveBeenCalled();
  });

  it("makes a picture once, keeps it, and answers the next visitor from the cache", async () => {
    const { upstream, cache, store, serve } = harness();
    const first = await serve(request(imageUrl(SANITY)));
    expect(first.headers.get("Cache-Control")).toBe(IMMUTABLE);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect(store.size).toBe(1);

    const second = await serve(request(imageUrl(SANITY, "&x=1")));
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(second.headers.get("Cache-Control")).toBe(IMMUTABLE);
    expect(second.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await second.text()).toBe("picture bytes");
  });

  it("keeps the WebP and the original apart", async () => {
    const { upstream, store, serve } = harness();
    await serve(request(imageUrl(SANITY)));
    await serve(request(imageUrl(SANITY), { headers: { Accept: "image/png" } }));
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(store.size).toBe(2);
  });

  it("stores through waitUntil, so the visitor is not kept waiting on the put", async () => {
    const { ctx, cache, serve } = harness();
    await serve(request(imageUrl("/contact-dubai-skyline.jpg")));
    expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it("stores a copy and still sends the body to the visitor", async () => {
    const { store, serve } = harness();
    const response = await serve(request(imageUrl(SANITY)));
    expect(await response.text()).toBe("picture bytes");
    expect(await [...store.values()][0]!.text()).toBe("picture bytes");
  });

  it.each([400, 404, 504])("never keeps a %i", async (status) => {
    const { cache, serve } = harness(() => picture(status));
    const response = await serve(request(imageUrl(SANITY)));
    expect(response.status).toBe(status);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("never keeps a picture from a source it has no rule for", async () => {
    const { cache, serve } = harness();
    await serve(request(imageUrl("https://example.com/a.jpg")));
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("neither reads nor keeps a request with no single key", async () => {
    const { upstream, cache, serve } = harness();
    const response = await serve(request(`${ORIGIN}/_next/image?url=%2Fa.jpg&w=640&w=750&q=75`));
    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(cache.match).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("still adds the headers when there is no key", async () => {
    const { serve } = harness();
    const response = await serve(request(imageUrl(SANITY), { method: "HEAD" }));
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("reads the picture's address with no url at all as an unknown source", async () => {
    const { cache, serve } = harness();
    const response = await serve(request(`${ORIGIN}/_next/image?w=640&q=75`));
    expect(response.headers.get("Cache-Control")).toBeNull();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("asks for the cache only when it needs it, since caches.default exists only on the Worker", async () => {
    const upstream = jest.fn(async () => new Response("page"));
    const cache = jest.fn(() => {
      throw new Error("no cache here");
    });
    const worker = withImageCache({ fetch: upstream }, cache);
    const response = await worker.fetch(new Request(`${ORIGIN}/`), {}, { waitUntil: jest.fn() });
    expect(await response.text()).toBe("page");
    expect(cache).not.toHaveBeenCalled();
  });

  it("keeps the handler's other entry points", () => {
    const scheduled = jest.fn();
    const worker = withImageCache(
      { fetch: jest.fn(), scheduled } as Handler<object> & { scheduled: jest.Mock },
      () => memoryCache().cache,
    ) as Handler<object> & { scheduled?: jest.Mock };
    expect(worker.scheduled).toBe(scheduled);
  });
});

// The key chooses a format the way OpenNext does. If an upgrade changes how
// OpenNext reads Accept (lower-casing it, or weighing q=0), this fails before
// the two can disagree and the cache keeps one format under the other's key.
describe("OpenNext's own reading of Accept", () => {
  const template = readFileSync(
    join(__dirname, "../../../node_modules/@opennextjs/cloudflare/dist/cli/templates/images.js"),
    "utf8",
  );

  it("takes the header as it comes", () => {
    expect(template).toContain('const acceptHeader = requestHeaders.get("Accept") ?? "";');
  });

  it("picks the first allowed format the header contains, case and all", () => {
    expect(template).toMatch(
      /for \(const allowedFormat of formats\) \{\s+if \(acceptHeader\.includes\(allowedFormat\)\) \{/,
    );
    expect(template.match(/acceptHeader/g)).toHaveLength(2);
  });
});
