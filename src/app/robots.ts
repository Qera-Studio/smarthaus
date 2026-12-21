import type { MetadataRoute } from "next";

/**
 * Production is crawlable; any other deployment is not, since an indexed copy
 * competes with the real one and can leak unreleased work. Decided at build from
 * DEPLOY_ENV: builds that set none (local, CI, production's) get the production
 * rules, so tests see what ships.
 */
export default function robots(): MetadataRoute.Robots {
  const env = process.env.DEPLOY_ENV;
  if (env && env !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  // Every crawler allowed, AI training crawlers included (Shivanshu, 2026-09-28;
  // SEO System §0a makes it a per-client call): they are how the site is found
  // and cited. The edge must not block what this allows (docs/runbooks/rate-limit.md).
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://smarthaus.ae/sitemap.xml",
  };
}
