import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { ABOUT_PAGE } from "../../../../sanity/seed/about-page";
import { POSTS } from "../../../../sanity/seed/blog";
import { CONTACT_PAGE } from "../../../../sanity/seed/contact-page";
import { HOME_PAGE } from "../../../../sanity/seed/home-page";
import { SITE_SETTINGS } from "../../../../sanity/seed/site-settings";
import { SOLUTION_PAGES } from "../../../../sanity/seed/solutions";
import { VISIT_PAGE } from "../../../../sanity/seed/visit-page";

/**
 * The client's approved AI images (Shivanshu, 2026-12-13; docs/project-guide.md,
 * Photography constraint): the hero strip, the hardware, the
 * Solutions menu, the solution features and the Process sheets, the
 * articles' pictures, inside them too, and About's and Contact's own
 * (2026-12-19), and the features' second pictures and About's opening (2026-12-21). They arrived as 6 to 113MB PNGs and were converted once to
 * JPEG; this holds a later replacement to the same budget, so a raw export
 * cannot slip back in.
 */
const APPROVED = [
  ...HOME_PAGE.hero.cards.map((card) => card.image),
  ...HOME_PAGE.hardware.items.map((item) => item.image),
  ...SITE_SETTINGS.solutionsMenu.items.map((item) => item.image),
  ...Object.values(SOLUTION_PAGES).flatMap(({ features }) => [
    features.image,
    features.secondImage!,
  ]),
  ...VISIT_PAGE.process.pages.flatMap((page) => page.images ?? []),
  ...POSTS.flatMap((post) => [
    post.image,
    ...post.body.flatMap((node) => (node._type === "articleImage" ? [node.image] : [])),
  ]).filter((picture) => !picture.stock),
  ABOUT_PAGE.opening.image!,
  ABOUT_PAGE.missionImage,
  CONTACT_PAGE.locationPhoto,
];

const file = (src: string) => join(process.cwd(), "public", src);

/** Well past the largest placed (586KB), well short of a raw export. */
const MAX_BYTES = 700_000;
/** The long edge the earlier optimise scripts used; deviceSizes stop at 2048. */
const MAX_EDGE = 2560;

describe("the approved pictures", () => {
  it("are the forty-seven of 2026-12-13, and row 132's articles' six, About's and Contact's of 2026-12-19, and the solution pages' second eight and About's opening of 2026-12-21", () => {
    expect(APPROVED).toHaveLength(64);
  });

  it("use no file twice", () => {
    const srcs = APPROVED.map((picture) => picture.src);
    expect(new Set(srcs).size).toBe(srcs.length);
  });

  it.each(APPROVED.map((picture) => [picture.src, picture] as const))(
    "%s is a JPEG within budget, not marked stock",
    (src, picture) => {
      expect(src).toMatch(/\.jpg$/);
      expect([...readFileSync(file(src)).subarray(0, 2)]).toEqual([0xff, 0xd8]);
      expect(statSync(file(src)).size).toBeLessThan(MAX_BYTES);
      expect(Math.max(picture.width, picture.height)).toBeLessThanOrEqual(MAX_EDGE);
      expect(picture.stock).toBeFalsy();
    },
  );
});
