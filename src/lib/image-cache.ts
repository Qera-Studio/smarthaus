/**
 * `/_next/image` on the Worker (checklist 84). OpenNext answers it before
 * Next's server sees the request, so `headers()` in next.config.ts never
 * reaches it: a resized Sanity picture went out with no Cache-Control and no
 * nosniff, and the Worker fetched and resized it again for every visitor.
 * Measured 2026-12-14 (Compliance): the article's LCP 3.13s on the Worker
 * against 2.5s, only the picture's load slower than on `next start`.
 *
 * `withImageCache` wraps OpenNext's handler (worker.js at the root): a 200
 * gets its headers here, and is kept in Cloudflare's edge cache, keyed by the
 * picture, its size and the formats the browser takes. The edge cache answers
 * only on a custom domain; on workers.dev `put` and `match` do nothing.
 */

/** Next's own value for its fingerprinted files. */
export const IMMUTABLE = "public, max-age=31536000, immutable";

/** next.config.ts's rule for public/ files; a test holds the two together. */
export const PUBLIC_ASSET = "public, max-age=86400, stale-while-revalidate=604800";

const PATH = "/_next/image";
const KEY_PARAMS = ["url", "w", "q"] as const;
const FORMATS = ["image/avif", "image/webp"];

/** The part of the Cache API this needs: `caches.default` on the Worker. */
export interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

export interface Handler<Env> {
  fetch(
    request: Request,
    env: Env,
    ctx: { waitUntil(promise: Promise<unknown>): void },
  ): Response | Promise<Response>;
}

/**
 * How long a picture may be kept, by where it comes from. Sanity's asset ids
 * are hashes of the file, so a changed picture is a new address: immutable.
 * public/ files keep their names when they change: a day.
 */
export function imageCacheControl(source: string): string | null {
  if (source.startsWith("https://cdn.sanity.io/")) return IMMUTABLE;
  if (source.startsWith("/_next/static/media/")) return IMMUTABLE;
  if (source.startsWith("/") && !source.startsWith("//")) return PUBLIC_ASSET;
  return null;
}

/** A 200 with this site's headers added; anything else as it came. */
export function withImageHeaders(response: Response, source: string): Response {
  if (response.status !== 200) return response;
  const headers = new Headers(response.headers);
  const cacheControl = imageCacheControl(source);
  if (cacheControl) headers.set("Cache-Control", cacheControl);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * The edge cache's key: the picture, its width and quality, and which of the
 * formats Next can choose the browser takes, since the Cache API ignores
 * Vary. Other parameters are dropped, so they cannot make new entries. Null,
 * so nothing is cached, for anything but a GET with each of the three once.
 */
export function imageCacheKey(request: Request): Request | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  const key = new URL(PATH, url.origin);
  for (const name of KEY_PARAMS) {
    const values = url.searchParams.getAll(name);
    if (values.length !== 1) return null;
    key.searchParams.set(name, values[0]!);
  }
  // As OpenNext reads it, case and all (templates/images.js, parseImageRequest):
  // a key that chose differently would keep one format under the other's name.
  const accept = request.headers.get("Accept") ?? "";
  key.searchParams.set(
    "f",
    FORMATS.filter((type) => accept.includes(type)).join(",") || "original",
  );
  return new Request(key.toString());
}

/** OpenNext's handler, with `/_next/image` served through the edge cache. */
export function withImageCache<Env>(handler: Handler<Env>, cache: () => EdgeCache): Handler<Env> {
  return {
    ...handler,
    async fetch(request, env, ctx) {
      if (new URL(request.url).pathname !== PATH) return handler.fetch(request, env, ctx);
      const key = imageCacheKey(request);
      if (key) {
        const hit = await cache().match(key);
        if (hit) return hit;
      }
      const source = new URL(request.url).searchParams.get("url") ?? "";
      const response = withImageHeaders(await handler.fetch(request, env, ctx), source);
      if (key && response.status === 200 && imageCacheControl(source)) {
        ctx.waitUntil(cache().put(key, response.clone()));
      }
      return response;
    },
  };
}
