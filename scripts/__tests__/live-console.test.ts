/**
 * @jest-environment node
 */
import { COLLECT, routesFrom } from "../live-console.mjs";

describe("the live console check", () => {
  it("opens every page the sitemap lists, in both languages, at the base it is given", () => {
    const xml = `<urlset><url><loc>https://smarthaus.ae</loc>
      <xhtml:link rel="alternate" hreflang="ar" href="https://smarthaus.ae/ar"/></url>
      <url><loc>https://smarthaus.ae/pricing</loc>
      <xhtml:link rel="alternate" hreflang="ar" href="https://smarthaus.ae/ar/pricing"/>
      <xhtml:link rel="alternate" hreflang="en" href="https://smarthaus.ae/pricing"/></url></urlset>`;
    expect(routesFrom(xml, "https://preview.example")).toEqual([
      "https://preview.example/",
      "https://preview.example/ar",
      "https://preview.example/pricing",
      "https://preview.example/ar/pricing",
    ]);
  });

  it("answers every call that would record a visit, and none of the tags themselves", () => {
    for (const url of [
      "https://region1.google-analytics.com/g/collect?v=2&tid=G-X",
      "https://region1.analytics.google.com/g/collect?v=2",
      "https://k.clarity.ms/collect",
      "https://c.bing.com/c.gif",
      "https://smarthaus.ae/_vercel/insights/view",
      "https://smarthaus.ae/_vercel/speed-insights/vitals",
    ]) {
      expect([url, COLLECT.test(url)]).toEqual([url, true]);
    }
    for (const url of [
      "https://www.googletagmanager.com/gtag/js?id=G-X",
      "https://www.clarity.ms/tag/abc",
      "https://scripts.clarity.ms/0.8/clarity.js",
      "https://smarthaus.ae/contact",
    ]) {
      expect([url, COLLECT.test(url)]).toEqual([url, false]);
    }
  });
});
