/**
 * @jest-environment node
 */
import { isSafeHref, LINK_FIELD } from "../safe-href";

describe("isSafeHref", () => {
  it.each([
    "https://wa.me/971543755150",
    "HTTPS://www.instagram.com/smarthaus.dxb",
    "mailto:hello@smarthaus.ae",
    "tel:+971543755150",
    "/",
    "/contact",
    "/privacy#cookies",
    "/sitemap.xml",
  ])("follows %s", (href) => {
    expect(isSafeHref(href)).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "http://smarthaus.ae",
    "//evil.example",
    "/\\evil.example",
    " https://smarthaus.ae",
    "https:evil.example",
    "contact",
    "#cookies",
    "",
  ])("refuses %j", (href) => {
    expect(isSafeHref(href)).toBe(false);
  });
});

describe("LINK_FIELD", () => {
  it("names every field that holds a link, and no other", () => {
    for (const name of ["href", "mapsUrl", "parentHref", "creditHref", "linkHref", "helperHref"]) {
      expect([name, LINK_FIELD.test(name)]).toEqual([name, true]);
    }
    for (const name of ["hrefLabel", "label", "url_", "title", "_href", "chref"]) {
      expect([name, LINK_FIELD.test(name)]).toEqual([name, false]);
    }
  });
});
