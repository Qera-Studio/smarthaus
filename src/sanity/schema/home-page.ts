// The homepage, one tab per section. The section order is the page's (code);
// what each section says, and its pictures and items, are here.
import {
  list,
  maxWords,
  obj,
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
    // Six cards under the hardware (Shivanshu, 2026-12-21). Their layout,
    // grounds and drawings are code's (src/components/Bento/).
    group(
      "bento",
      obj("bento", "Six cards", [
        str("heading", "Heading, read to a screen reader and not shown"),
        obj("privacy", "Privacy, beside the villa", [str("title", "Title"), txt("text", "Text")]),
        obj("team", "One team", [
          plain("figure", "Figure"),
          str("word", "Word beside the figure"),
          str("title", "Title, read to a screen reader in place of the two"),
          txt("text", "Text"),
        ]),
        obj("response", "Response time", [
          plain("figure", "Figure"),
          str("title", "Title, read to a screen reader in place of the figure"),
          txt("text", "Text"),
        ]),
        obj("licence", "SIRA licence", [str("title", "Title"), txt("text", "Text")]),
        obj("lockIn", "No lock-in, over the lock", [str("title", "Title")]),
        obj("demo", "Demo", [
          str("cta", "Link to the site visit page"),
          str("title", "Title"),
          txt("text", "Text"),
        ]),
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
      obj("enquiry", "Contact card, on the About page too", [
        str("title", "Heading"),
        txt("standfirst", "Line under it"),
      ]),
    ),
    // The three newest articles under the contact card (Shivanshu,
    // 2026-11-20). Chosen by date, never by hand, as on a solution page.
    group("articles", str("articlesHeading", "Articles heading")),
  ],
  [
    { name: "hero", title: "Hero", default: true },
    { name: "hardware", title: "Hardware" },
    { name: "stats", title: "Figures" },
    { name: "connectivity", title: "Connectivity" },
    { name: "processCards", title: "Process cards" },
    { name: "bento", title: "Six cards" },
    { name: "care", title: "Maintenance" },
    { name: "pricing", title: "Packages" },
    { name: "enquiry", title: "Contact card" },
    { name: "articles", title: "Articles" },
    { name: "seo", title: "Search" },
  ],
);
