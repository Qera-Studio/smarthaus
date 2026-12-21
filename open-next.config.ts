import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";

/**
 * Pages render at build and revalidate only on demand, when the Studio's
 * publish webhook expires the content tag (src/app/api/revalidate). That needs
 * a cache the Worker can rewrite (R2; static assets are read-only) and a tag
 * cache (D1). No queue: OpenNext needs one only for time-based revalidation.
 */
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  tagCache: d1NextTagCache,
});
