import { lang } from "next/root-params";

import { generateMetadata } from "../page";
import { CONTACT_PAGE } from "../../../../../sanity/seed/contact-page";
import ARABIC from "../../../../../sanity/seed/ar/contactPage.json";
import { ui } from "../../../../content/ui";
import type { Locale } from "../../../../lib/locale";
import { OG_IMAGES } from "../../../../lib/metadata";
import { getDoc } from "../../../../sanity/fetch";

/**
 * /contact's share card is the foot of the page's tall picture, where there
 * are villas and palms and no skyline (Shivanshu, 2026-12-20). What fails
 * quietly is the card cut back to the towers, or described by the whole
 * picture's alt, which names what the card does not show.
 */

// The form's server action imports the mail client, which jsdom cannot load.
jest.mock("../actions", () => ({ submitEnquiry: jest.fn(), submitShortEnquiry: jest.fn() }));

const SKYLINE = { en: CONTACT_PAGE.locationPhoto.alt, ar: ARABIC["locationPhoto.alt"] };
const card = async (locale: Locale) => {
  jest.mocked(lang).mockResolvedValue(locale);
  const { openGraph } = await generateMetadata();
  return openGraph!.images as { url: string; alt: string }[];
};

afterEach(() => {
  jest.mocked(lang).mockResolvedValue("en");
});

describe.each(["en", "ar"] as const)("the contact page's share card, %s", (locale) => {
  it("is the page's own picture, cut from its foot", async () => {
    const images = await card(locale);
    expect(images).toHaveLength(1);
    expect(images[0]!.url).toContain(CONTACT_PAGE.locationPhoto.src);
    expect(images[0]!.url).toContain("&fit=crop&crop=focalpoint&fp-x=0.5&fp-y=0.76&");
  });

  it("says what the card shows, not what the whole picture does", async () => {
    const { alt } = (await card(locale))[0]!;
    expect(alt).toBe(ui(locale).contactCard);
    expect(alt).not.toBe(SKYLINE[locale]);
    expect(alt).not.toMatch(/Burj|tower|Downtown|برج|أبراج|وسط مدينة/i);
    expect(alt.length).toBeGreaterThanOrEqual(20);
    expect(alt.length).toBeLessThanOrEqual(125);
  });
});

it("leaves the picture on the page described whole, skyline and all", () => {
  expect(SKYLINE.en).toContain("Burj Khalifa");
  expect(SKYLINE.ar).toContain("برج خليفة");
});

it("keeps the site's cards while the picture is marked temporary stock", async () => {
  jest.mocked(getDoc).mockResolvedValueOnce({
    ...CONTACT_PAGE,
    locationPhoto: { ...CONTACT_PAGE.locationPhoto, stock: true },
  });
  expect(await card("en")).toEqual(OG_IMAGES);
});
