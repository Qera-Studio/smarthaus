import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";

/**
 * How the site runs on Cloudflare Workers (2.1.0, Shivanshu, 2026-12-13).
 *
 * Pages render at build and are revalidated only on demand, when the Studio's
 * publish webhook expires the content tag (src/app/api/revalidate). That
 * needs a cache the Worker can rewrite (R2; the static-assets cache is
 * read-only) and a tag cache to record each expiry (D1). No queue: OpenNext
 * needs one only for time-based revalidation, which nothing here uses.
 */
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  tagCache: d1NextTagCache,
});
