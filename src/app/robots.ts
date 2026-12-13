import type { MetadataRoute } from "next";

/**
 * Production is crawlable; any other deployment is not. A preview is a copy of
 * the site at another address, and an indexed copy competes with the real one
 * and can leak unreleased work.
 *
 * Decided at build, from DEPLOY_ENV. Local and CI builds set none and get the
 * production rules, so tests see what ships; so does the production build,
 * whose Worker sets it to "production" for the code that reads it at run time.
 */
export default function robots(): MetadataRoute.Robots {
  const env = process.env.DEPLOY_ENV;
  if (env && env !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  // Every crawler is allowed, AI training crawlers included: decided by
  // Shivanshu on 2026-09-28 (SEO System §0a makes it a per-client call; a
  // refusal list shipped briefly in Phase 5 and was taken out). Search,
  // answer-engine and user-directed crawlers are how the site is found and
  // cited. The firewall must not block what this allows
  // (docs/runbooks/vercel-firewall.md).
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://smarthaus.ae/sitemap.xml",
  };
}
