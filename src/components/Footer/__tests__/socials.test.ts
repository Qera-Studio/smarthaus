import { readFileSync } from "node:fs";
import { join } from "node:path";

// The footer's social links. A profile not live yet points at the platform's
// home page and says so in its label; none is seeded since X came out of the
// footer (Shivanshu, 2026-12-13), and the Studio's rule still holds one.
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";
import { socialRule } from "../../../../src/sanity/schema/site-settings";
import { SOCIAL_ICONS } from "../socials";
import { arabicFile } from "../../../../sanity/seed/ar";

// The profiles are content (siteSettings.socials); the glyphs are code. Joined
// here, as the footer joins them. The seed is what the ci dataset holds.
const SOCIALS = SITE_SETTINGS.socials.map((social) => ({
  ...social,
  ...SOCIAL_ICONS[social.id],
}));

const SUFFIX = " (profile coming soon)";

/** A platform's bare home page: https, no path beyond "/", no query. */
function isBareHomePage(href: string): boolean {
  const url = new URL(href);
  return url.protocol === "https:" && (url.pathname === "/" || url.pathname === "") && !url.search;
}

const pending = SOCIALS.filter((social) => social.pending);
const live = SOCIALS.filter((social) => !social.pending);

describe("footer socials", () => {
  it("lists the six platforms in the designed order", () => {
    expect(SOCIALS.map((social) => social.id)).toEqual([
      "whatsapp",
      "instagram",
      "facebook",
      "linkedin",
      "tiktok",
      "snapchat",
    ]);
  });

  it("gives every link a unique id", () => {
    expect(new Set(SOCIALS.map((social) => social.id)).size).toBe(SOCIALS.length);
  });

  it("names the brand and the platform in every label", () => {
    for (const social of SOCIALS) expect(social.label).toMatch(/^Smarthaus on \S/);
  });

  it("gives every link an https href", () => {
    for (const social of SOCIALS) expect(new URL(social.href).protocol).toBe("https:");
  });

  it("gives every icon a non-empty path, drawn in the chip's ink", () => {
    for (const social of SOCIALS) expect(social.path.trim()).toMatch(/^M/);
  });

  it("keeps WhatsApp live: it is the one real channel", () => {
    const whatsapp = SOCIALS.find((social) => social.id === "whatsapp")!;
    expect(whatsapp.pending).toBeFalsy();
    expect(whatsapp.href).toMatch(/^https:\/\/wa\.me\/\d+$/);
    expect(whatsapp.label).toBe("Smarthaus on WhatsApp");
  });

  it("draws WhatsApp as its official one-colour glyph, the same one as the square in the corner", () => {
    // The ring and the handset of WhatsApp's own logo file. Its green bubble
    // suited neither place, and came out of the square's file last
    // (Shivanshu, 2026-12-21), which is one path in the site's light ink.
    const whatsapp = SOCIALS.find((social) => social.id === "whatsapp")!;
    const svg = readFileSync(join(process.cwd(), "public", "whatsapp.svg"), "utf8");
    const paths = [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
    expect(paths).toEqual([whatsapp.path]);
    const tokens = readFileSync(join(process.cwd(), "src/styles/_variables.scss"), "utf8");
    const light = tokens.match(/^\$brown-50: (#\w+);/m)![1];
    expect([...svg.matchAll(/fill="([^"]+)"/g)].map((m) => m[1])).toEqual([light]);
    expect(svg).not.toMatch(/gradient|stroke/i);
  });

  it("draws WhatsApp's glyph 20 in 24, as the other marks are drawn", () => {
    // The glyph's extent, measured in Chrome (getBBox): its tail dips under
    // the 128 grid, so the longer side is the height.
    const glyph = { width: 128, height: 128.574 };
    const [x, y, w, h] = SOCIAL_ICONS.whatsapp.viewBox!.split(" ").map(Number);
    expect(w).toBeCloseTo((glyph.height * 24) / 20, 3);
    expect(h).toBe(w);
    // Centred: as much margin before the glyph as after it, both ways.
    expect(x).toBeCloseTo(-(w! - glyph.width) / 2, 3);
    expect(y).toBeCloseTo(-(w! - glyph.height) / 2, 3);
    for (const social of SOCIALS.filter((s) => s.id !== "whatsapp"))
      expect(SOCIAL_ICONS[social.id].viewBox).toBeUndefined();
  });

  it("pairs each Arabic label with its English one's platform", () => {
    // The Arabic is kept by position (socials[3].label), so a row taken out
    // moves every later one up: when X came out (2026-12-13), LinkedIn's
    // Arabic would otherwise have named X, and Snapchat's would have gone.
    const arabic = arabicFile("siteSettings");
    SITE_SETTINGS.socials.forEach((social, i) => {
      const platform = social.label.replace(/^Smarthaus on /, "").replace(SUFFIX, "");
      expect(arabic[`socials[${i}].label`]).toMatch(new RegExp(`^Smarthaus على ${platform}( |$)`));
    });
    expect(Object.keys(arabic).filter((key) => key.startsWith("socials["))).toHaveLength(
      SITE_SETTINGS.socials.length,
    );
  });

  it("has no placeholder profile: X, the last, came out (Shivanshu, 2026-12-13)", () => {
    expect(pending).toEqual([]);
  });

  it.each([
    ["instagram", "https://www.instagram.com/smarthaus_dxb/", "Instagram"],
    ["facebook", "https://www.facebook.com/profile.php?id=61596663210810", "Facebook"],
    ["linkedin", "https://www.linkedin.com/company/smarthaus-smart-home-automation", "LinkedIn"],
    // Live with their marks since 2026-12-12 (Shivanshu).
    ["tiktok", "https://www.tiktok.com/@smarthaus.home.aut", "TikTok"],
    ["snapchat", "https://www.snapchat.com/add/smarthaus.ae", "Snapchat"],
  ])("links %s to the Smarthaus profile, named without the pending suffix", (id, href, name) => {
    // Instagram is smarthaus_dxb (Shivanshu, 2026-12-13); smarthaus.dxb showed
    // a logged-out visitor "Profile isn't available" on 2026-12-04.
    const social = live.find((s) => s.id === id)!;
    expect(social.href).toBe(href);
    expect(isBareHomePage(social.href)).toBe(false);
    expect(social.label).toBe(`Smarthaus on ${name}`);
    expect(socialRule({ label: { en: social.label }, pending: social.pending })).toBe(true);
  });

  describe.each(live.map((social) => [social.id, social] as const))("live %s", (_id, social) => {
    it("points at a specific profile, not a platform's home page", () => {
      // Clearing `pending` without a real URL fails here.
      expect(isBareHomePage(social.href)).toBe(false);
    });

    it("does not claim to be coming soon", () => {
      expect(social.label).not.toContain("coming soon");
    });
  });
});

describe("the Studio's rule for a profile", () => {
  const label = (en: string) => ({ en });

  it("accepts a pending profile that says so, and a live one that does not", () => {
    expect(socialRule({ label: label(`Smarthaus on X${SUFFIX}`), pending: true })).toBe(true);
    expect(socialRule({ label: label("Smarthaus on X") })).toBe(true);
  });

  it("refuses a pending profile whose name does not say it is coming soon", () => {
    expect(socialRule({ label: label("Smarthaus on X"), pending: true })).toMatch(
      /must end its name/,
    );
  });

  it("refuses a live profile still named as coming soon", () => {
    expect(socialRule({ label: label(`Smarthaus on X${SUFFIX}`), pending: false })).toMatch(
      /Remove/,
    );
  });

  it("treats an empty profile as live, with nothing to say", () => {
    expect(socialRule(undefined)).toBe(true);
  });

  it("holds every seeded profile", () => {
    for (const social of SITE_SETTINGS.socials) {
      expect(socialRule({ label: label(social.label), pending: social.pending })).toBe(true);
    }
  });
});
