// The Worker's entry (wrangler.jsonc "main", checklist 84): OpenNext's own
// worker, built by `pnpm cf:build`, with /_next/image given its headers and
// Cloudflare's edge cache (src/lib/image-cache.ts, where the logic and its
// tests are), and the static Studio's own routes answered with its page from
// the assets (src/lib/studio-assets.ts, checklist 264). OpenNext's
// custom-worker guide is the pattern:
// https://opennext.js.org/cloudflare/howtos/custom-worker. No Durable
// Object is re-exported: the caches are R2 and D1 (open-next.config.ts).
//
// JavaScript, not TypeScript: the file it wraps exists only after a build, so
// TypeScript could not resolve it before one and would read all of OpenNext's
// output after one.
import openNext from "./.open-next/worker.js";
import { withImageCache } from "./src/lib/image-cache";
import { withStudio } from "./src/lib/studio-assets";

export default withStudio(withImageCache(openNext, () => caches.default));
