// The homepage, one tab per section. The section order is the page's (code);
// what each section says, and its pictures and items, are here.
import type { ProcessLayout } from "../types";
import {
  list,
  maxWords,
  obj,
  optional,
  paragraphs,
  pic,
  plain,
  seoField,
  singleton,
  str,
  txt,
  type SchemaField,
} from "./primitives";

/** The stylesheet's word counts (HomeHero.module.scss, $hero-*-words). */
export const HERO_TITLE_WORDS = 6;
export const HERO_LEDE_WORDS = 24;

/** How many pictures each Process grid has room for. */
export const IMAGES_PER_LAYOUT: Readonly<Record<ProcessLayout, number>> = {
  intro: 0,
  portraitLead: 2,
  wideRight: 1,
  bannerSplit: 2,
  stacked: 1,
  offsetPair: 2,
};

const LAYOUT_TITLES: Readonly<Record<ProcessLayout, string>> = {
  intro: "Intro: text only",
  portraitLead: "Portrait, then text over a picture (2 pictures)",
  wideRight: "Text, then one wide picture (1 picture)",
  bannerSplit: "Banner, then text and a picture (2 pictures)",
  stacked: "Text over a full-width picture (1 picture)",
  offsetPair: "Wide picture and text, then an offset picture (2 pictures)",
};

/** The Process sheet's picture count must fit its grid. */
export function processRule(
  value: { layout?: ProcessLayout; images?: unknown[] } | undefined,
): true | string {
  if (!value?.layout) return true;
  const want = IMAGES_PER_LAYOUT[value.layout];
  const have = value.images?.length ?? 0;
  return have === want || `This layout has room for ${want} picture(s); it has ${have}.`;
}

export const HARDWARE_ICONS = [
  "ac.svg",
  "cctv.svg",
  "curtains.svg",
  "garageDoor.svg",
  "lighting.svg",
  "smartLock.svg",
  "smartScreen.svg",
  "tv.svg",
] as const;

/**
 * The three process cards. Their drawings are code's, in
 * src/components/ProcessCards/drawings.json, matched to the steps by order.
 */
export const PROCESS_CARD_COUNT = 3;

const group = (name: string, field: SchemaField): SchemaField => ({ ...field, group: name });

export const homePage = singleton(
  "homePage",
  "Homepage",
  [
    group("seo", seoField),
    group(
      "hero",
      obj("hero", "Hero", [
        str("title", "Heading", {
          validation: (rule) => rule.required().custom(maxWords(HERO_TITLE_WORDS)),
        }),
        txt("lede", "Lede", {
          validation: (rule) => rule.required().custom(maxWords(HERO_LEDE_WORDS)),
        }),
        str("visitCta", "Site visit button"),
        str("whatsappCta", "WhatsApp button"),
        txt("whatsappMessage", "WhatsApp message, pre-filled"),
        list("proof", "Proof line (the first gets the star)", {
          name: "localeString",
          type: "localeString",
        }),
        str("stripLabel", "Name of the picture strip, for screen readers"),
        list(
          "cards",
          "Picture strip",
          obj(
            "card",
            "Card",
            [
              plain("id", "Id"),
              str("title", "Title"),
              txt("line", "Line"),
              str("cta", "Link text"),
              plain("href", "Goes to (its solution's page)"),
              pic("image", "Picture"),
            ],
            "title",
          ),
        ),
      ]),
    ),
    group(
      "hardware",
      obj("hardware", "What goes in the house", [
        str("heading", "Heading"),
        txt("lead", "Lead"),
        list(
          "items",
          "Components",
          obj(
            "component",
            "Component",
            [
              plain("id", "Id"),
              str("title", "Title"),
              txt("description", "Description"),
              str("cta", "Button"),
              plain("href", "Goes to (its solution's page)"),
              plain("icon", "Icon", { options: { list: [...HARDWARE_ICONS] } }),
              pic("image", "Picture"),
            ],
            "title",
          ),
        ),
      ]),
    ),
    group(
      "stats",
      obj("stats", "Figures", [
        str("heading", "Heading"),
        txt("statement", "The line beside the heading, filled in as it scrolls"),
        list(
          "items",
          "Figures (each confirmed against our records)",
          obj(
            "stat",
            "Figure",
            [plain("value", "Figure"), str("label", "What it counts")],
            "value",
          ),
        ),
      ]),
    ),
    group(
      "connectivity",
      obj("connectivity", "Standards we connect", [str("heading", "Heading"), txt("lead", "Lead")]),
    ),
    // Visit, install, maintain, above the hardware (Shivanshu, 2026-12-20).
    group(
      "processCards",
      obj("processCards", "Process cards", [
        str("heading", "Heading"),
        txt("subtext", "The line under it"),
        list(
          "steps",
          `Steps (exactly ${PROCESS_CARD_COUNT}: visit, install, maintain, each over its drawing)`,
          obj("step", "Step", [str("title", "Title"), txt("text", "One or two sentences")]),
          { validation: (rule) => rule.required().length(PROCESS_CARD_COUNT) },
        ),
      ]),
    ),
    group(
      "process",
      obj("process", "Process", [
        str("heading", "Heading"),
        str("stepLabel", 'Before each step number ("Step")'),
        list("pages", "Sheets", {
          ...obj(
            "sheet",
            "Sheet",
            [
              plain("id", "Id"),
              optional(plain("step", "Step number, e.g. 01")),
              str("title", "Title"),
              paragraphs("body", "Paragraphs"),
              str("duration", "Duration, as shown"),
              plain("layout", "Layout", {
                options: {
                  list: Object.entries(LAYOUT_TITLES).map(([value, title]) => ({ value, title })),
                },
              }),
              optional(list("images", "Pictures", { name: "figure", type: "figure" })),
            ],
            "title",
          ),
          validation: (rule) => rule.custom((value) => processRule(value as never)),
        }),
      ]),
    ),
    group(
      "care",
      obj("care", "Maintenance", [
        str("heading", "Heading"),
        txt("lead", "Lead"),
        str("packagesHeading", "Packages heading"),
        list(
          "packages",
          "Packages",
          obj(
            "package",
            "Package",
            [
              str("name", "Name"),
              txt("description", "Description"),
              plain("tone", "Card colour", { options: { list: ["light", "dark"] } }),
            ],
            "name",
          ),
        ),
      ]),
    ),
    group(
      "pricing",
      obj("pricing", "Packages teaser", [
        str("heading", "Heading"),
        txt("standfirst", "Standfirst"),
        str("compareCta", "Compare button"),
      ]),
    ),
    group(
      "enquiry",
      obj("enquiry", "Enquiry form", [str("title", "Heading"), txt("standfirst", "Standfirst")]),
    ),
    // The three newest articles under the enquiry form (Shivanshu,
    // 2026-11-20). Chosen by date, never by hand, as on a solution page.
    group("articles", str("articlesHeading", "Articles heading")),
  ],
  [
    { name: "hero", title: "Hero", default: true },
    { name: "hardware", title: "Hardware" },
    { name: "stats", title: "Figures" },
    { name: "connectivity", title: "Connectivity" },
    { name: "processCards", title: "Process cards" },
    { name: "process", title: "Process" },
    { name: "care", title: "Maintenance" },
    { name: "pricing", title: "Packages" },
    { name: "enquiry", title: "Enquiry" },
    { name: "articles", title: "Articles" },
    { name: "seo", title: "Search" },
  ],
);
