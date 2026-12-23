/**
 * @jest-environment node
 */
import { faqDataRule, faqRule } from "../schema/faq";
import { FAQ_DATA_BUDGET } from "../../lib/faq-data";
import { HERO_LEDE_WORDS, HERO_TITLE_WORDS } from "../schema/home-page";
import { IMAGES_PER_LAYOUT, processRule } from "../schema/visit-page";
import { ANCHOR_ID, anchor, hasPlaceholder, legalRule } from "../schema/legal";
import { ABOUT_ICONS, aboutPage, faqPage, pricingPage } from "../schema/pages";
import {
  figure,
  link,
  list,
  localeString,
  maxChars,
  maxWords,
  obj,
  optional,
  paragraphs,
  plain,
  singleton,
  str,
  type SchemaField,
  url,
} from "../schema/primitives";
import { LINK_FIELD } from "../../lib/safe-href";
import { seoRule } from "../schema/seo";
import { schemaTypes } from "../schema";
import { siteSettings } from "../schema/site-settings";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** A field's validation as the Studio runs it: the first problem, or true. */
function validate(field: SchemaField, value: unknown, document?: unknown): true | string {
  let problem: true | string = true;
  let required = false;
  const rule = {
    required: () => {
      required = true;
      return rule;
    },
    min: () => rule,
    email: () => rule,
    unique: () => rule,
    custom: (fn: (v: unknown, ctx: { document: unknown }) => true | string) => {
      if (problem === true && value !== undefined) problem = fn(value, { document });
      return rule;
    },
  };
  field.validation?.(rule as never);
  if (required && (value === undefined || value === "")) return "Required";
  return problem;
}

/** A field's custom check on an empty field: the Studio runs it there; validate() skips it. */
function customOnEmpty(field: SchemaField, document?: unknown): unknown {
  let result: unknown;
  const rule = {
    required: () => rule,
    custom: (fn: (v: unknown, ctx: { document: unknown }) => unknown) => {
      result = fn(undefined, { document });
      return rule;
    },
  };
  field.validation?.(rule as never);
  return result;
}

const field = (parent: SchemaField, name: string) => parent.fields!.find((f) => f.name === name)!;

describe("every type, as the Studio's own validator reads it", () => {
  // Sanity refuses an array member named after a built-in type it is not:
  // { name: "string", type: "text" } broke the whole Studio, and Jest cannot load its validator.
  const BUILT_IN = `string text number boolean array object block image file date datetime
    url slug reference span email geopoint`.split(/\s+/);

  function members(node: unknown, path: string, out: string[]) {
    if (Array.isArray(node)) node.forEach((n, i) => members(n, `${path}[${i}]`, out));
    else if (node && typeof node === "object") {
      const n = node as { name?: string; type?: string; of?: unknown[] };
      for (const m of (n.of ?? []) as { name?: string; type?: string }[]) {
        if (m.name && BUILT_IN.includes(m.name) && m.name !== m.type) out.push(`${path}.${m.name}`);
      }
      for (const [k, v] of Object.entries(node)) members(v, `${path}.${n.name ?? k}`, out);
    }
  }

  it("names no array member after a built-in type it is not", () => {
    const bad: string[] = [];
    members(schemaTypes, "schema", bad);
    expect(bad).toEqual([]);
  });

  it("would catch the member that broke the Studio", () => {
    const bad: string[] = [];
    members([{ name: "t", type: "array", of: [{ name: "string", type: "text" }] }], "x", bad);
    expect(bad).toHaveLength(1);
  });
});

describe("the field helpers", () => {
  it("makes copy and plain values required, and optional() lifts it", () => {
    for (const f of [plain("a", "A"), str("b", "B")])
      expect(validate(f, undefined)).toBe("Required");
    expect(validate(optional(str("c", "C")), undefined)).toBe(true);
  });

  it("previews an object by its first field, reading the English of copy", () => {
    expect(obj("x", "X", [str("title", "T")]).preview).toEqual({ select: { title: "title.en" } });
    expect(obj("x", "X", [plain("id", "I")]).preview).toEqual({ select: { title: "id" } });
    expect(obj("x", "X", [plain("id", "I"), str("name", "N")], "name").preview).toEqual({
      select: { title: "name.en" },
    });
  });

  it("requires a list to have at least one item", () => {
    expect(list("l", "L", link).type).toBe("array");
    expect(validate(list("l", "L", link), undefined)).toBe("Required");
  });

  it("holds paragraphs as a list of localized text", () => {
    expect(paragraphs("body", "Body").of).toEqual([{ name: "localeText", type: "localeText" }]);
  });

  it("gives a singleton its groups only when it has some", () => {
    expect(singleton("a", "A", [])).not.toHaveProperty("groups");
    expect(singleton("a", "A", [], [{ name: "g", title: "G" }]).groups).toEqual([
      { name: "g", title: "G" },
    ]);
  });
});

describe("every link field", () => {
  // Every field the schema names as a link (LINK_FIELD), wherever it sits.
  function links(node: unknown, out: SchemaField[]) {
    if (Array.isArray(node)) node.forEach((n) => links(n, out));
    else if (node && typeof node === "object") {
      const n = node as SchemaField;
      if (typeof n.name === "string" && n.type === "string" && LINK_FIELD.test(n.name)) out.push(n);
      Object.values(node).forEach((v) => links(v, out));
    }
  }
  const found: SchemaField[] = [];
  links(schemaTypes, found);

  it("is found under every name a link has", () => {
    expect(new Set(found.map((f) => f.name))).toEqual(
      new Set(["href", "mapsUrl", "parentHref", "creditHref", "linkHref", "helperHref"]),
    );
  });

  it("refuses a link the site may not follow, and says what to write", () => {
    for (const f of found) {
      for (const href of [
        "javascript:alert(1)",
        "data:text/html,x",
        "http://x.example",
        "//x.example",
      ]) {
        expect([f.name, href, validate(f, href)]).toEqual([
          f.name,
          href,
          "Start the link with https://, mailto:, tel: or / for a page on this site.",
        ]);
      }
    }
  });

  it("takes https, mailto, tel and a path on this site, and is required", () => {
    for (const f of found) {
      for (const href of ["https://wa.me/1", "mailto:a@b.ae", "tel:+9711", "/privacy#cookies"]) {
        expect([f.name, href, validate(f, href)]).toEqual([f.name, href, true]);
      }
      expect([f.name, validate(f, undefined)]).toEqual([f.name, "Required"]);
    }
  });

  it("holds the footer's links and the profile links to it, through url()", () => {
    expect(validate(field(link, "href"), "javascript:alert(1)")).not.toBe(true);
    expect(validate(url("x", "X"), "javascript:alert(1)")).not.toBe(true);
    expect(validate(url("x", "X"), 7)).toBe(true);
  });
});

describe("maxWords", () => {
  it("counts the words of copy, plain or localized", () => {
    expect(maxWords(3)("one two three")).toBe(true);
    expect(maxWords(3)({ en: "one two three four" })).toMatch(/At most 3 words/);
    expect(maxWords(3)({})).toBe(true);
  });

  it("holds the Arabic to the same count, and says it is the Arabic", () => {
    expect(maxWords(3)({ en: "one two three", ar: "واحد اثنان ثلاثة" })).toBe(true);
    expect(maxWords(3)({ en: "one two", ar: "واحد اثنان ثلاثة أربعة" })).toBe(
      "The Arabic: At most 3 words: each word has its own timing in the stylesheet.",
    );
  });
});

describe("maxChars", () => {
  it("holds each language to the box", () => {
    expect(maxChars(5)({ en: "abcde", ar: "أبجده" })).toBe(true);
    expect(maxChars(5)("abcdef")).toMatch(/this is 6/);
    expect(maxChars(5)({ en: "abc", ar: "أبجدهوز" })).toBe(
      "The Arabic: At most 5 characters, to fit its box: this is 7.",
    );
    expect(maxChars(5)(undefined)).toBe(true);
  });

  it("holds the hero to the counts its stylesheet times", () => {
    expect(HERO_TITLE_WORDS).toBe(6);
    expect(HERO_LEDE_WORDS).toBe(24);
  });
});

describe("seoRule", () => {
  const ok = { title: { en: "x".repeat(40) }, description: { en: "y".repeat(140) }, index: true };

  it("leaves a page out of search to its own devices", () => {
    expect(seoRule({ ...ok, title: { en: "Short" }, index: false })).toBe(true);
    expect(seoRule(undefined)).toBe(true);
  });

  it("holds a page in search to the title range, counting the site name", () => {
    expect(seoRule(ok)).toBe(true);
    expect(seoRule({ ...ok, title: { en: "x".repeat(15) } })).toMatch(/is 27 characters/);
    expect(seoRule({ ...ok, title: { en: "x".repeat(70) }, absolute: true })).toMatch(/30-60/);
  });

  it("holds a page in search to the description range", () => {
    expect(seoRule({ ...ok, description: { en: "short" } })).toMatch(/description is 5/);
    expect(seoRule({ ...ok, description: undefined })).toMatch(/description is 0/);
  });

  it("holds the Arabic to the same ranges once it is written", () => {
    const ar = {
      title: { ...ok.title, ar: "س".repeat(40) },
      description: { ...ok.description, ar: "ص".repeat(140) },
    };
    expect(seoRule({ ...ok, ...ar })).toBe(true);
    expect(seoRule({ ...ok, ...ar, title: { ...ar.title, ar: "س".repeat(10) } })).toMatch(
      /^The Arabic: The title as search shows it/,
    );
    expect(seoRule({ ...ok, ...ar, description: { ...ar.description, ar: "قصير" } })).toMatch(
      /^The Arabic: The description is 4/,
    );
    // Not yet written is the Arabic rule's to refuse, not this one's.
    expect(seoRule(ok)).toBe(true);
  });

  it("counts an exact title as written", () => {
    expect(seoRule({ ...ok, title: { en: "x".repeat(30) }, absolute: true })).toBe(true);
    expect(seoRule({ ...ok, title: undefined, absolute: true })).toMatch(/is 0 characters/);
  });
});

describe("processRule", () => {
  it.each(Object.entries(IMAGES_PER_LAYOUT))("gives %s exactly its %i pictures", (layout, n) => {
    const images = Array.from({ length: n }, () => ({}));
    expect(processRule({ layout: layout as never, images })).toBe(true);
    expect(processRule({ layout: layout as never, images: [...images, {}] })).toMatch(
      `room for ${n} picture`,
    );
  });

  it("says nothing until a layout is chosen", () => {
    expect(processRule({ images: [] })).toBe(true);
    expect(processRule(undefined)).toBe(true);
  });

  it("counts a sheet with no pictures as none", () => {
    expect(processRule({ layout: "stacked" })).toMatch("it has 0");
  });
});

describe("faqRule", () => {
  it("refuses a braced value with no note saying what is pending", () => {
    expect(faqRule({ answer: [{ en: "Since {YEAR}." }] })).toMatch(/braced/);
    expect(faqRule({ answer: [{ en: "Since {YEAR}." }], pending: "  " })).toMatch(/braced/);
  });

  it("accepts it with the note, and plain answers without one", () => {
    expect(faqRule({ answer: [{ en: "Since {YEAR}." }], pending: "Year unconfirmed." })).toBe(true);
    expect(faqRule({ answer: [{ en: "Across Dubai." }] })).toBe(true);
    expect(faqRule({ answer: [{}] })).toBe(true);
    expect(faqRule(undefined)).toBe(true);
  });
});

describe("faqDataRule, /faq's FAQPage budget", () => {
  const stored = (question: string, answer: string, structured?: boolean) => ({
    question: { en: question },
    answer: [{ en: answer }],
    structured,
  });

  it("accepts no ticked question at all, and an empty page", () => {
    expect(faqDataRule([{ entries: [stored("Q?", "A.")] }])).toBe(true);
    expect(faqDataRule(undefined)).toBe(true);
    expect(faqDataRule([{}])).toBe(true);
  });

  it("counts only the ticked questions", () => {
    const long = "x".repeat(FAQ_DATA_BUDGET.en);
    expect(faqDataRule([{ entries: [stored("Q?", long), stored("Q?", "A.", true)] }])).toBe(true);
  });

  it("refuses a ticked set over the budget, saying by how much", () => {
    const long = "x".repeat(FAQ_DATA_BUDGET.en);
    const verdict = faqDataRule([{ entries: [stored("Q?", long, true)] }]);
    expect(verdict).toMatch(new RegExp(`over the ${FAQ_DATA_BUDGET.en}`));
    expect(verdict).toMatch(/^In English, .* come to \d+ bytes/);
  });

  it("counts each language in bytes, so Arabic that fits by its letters is still refused", () => {
    // Two bytes to an Arabic letter: under Arabic's budget in letters, over in bytes,
    // and under English's in bytes, so only Arabic's own budget refuses it.
    const ar = "ب".repeat(FAQ_DATA_BUDGET.ar / 2 + 10);
    expect(ar.length).toBeLessThan(FAQ_DATA_BUDGET.ar);
    const entry = {
      question: { en: "Q?", ar: "س؟" },
      answer: [{ en: "A.", ar }],
      structured: true,
    };
    expect(faqDataRule([{ entries: [entry] }])).toMatch(
      new RegExp(`^In Arabic, .* come to \\d+ bytes, over the ${FAQ_DATA_BUDGET.ar}`),
    );
    expect(faqDataRule([{ entries: [{ ...entry, answer: [{ en: "A.", ar: "ب" }] }] }])).toBe(true);
  });

  it("adds the ticked questions across categories", () => {
    const half = "x".repeat(FAQ_DATA_BUDGET.en / 2);
    const one = [{ entries: [stored("Q?", half, true)] }];
    expect(faqDataRule(one)).toBe(true);
    expect(faqDataRule([...one, ...one])).not.toBe(true);
  });

  it("reads a question or answer with no English as empty, rather than failing", () => {
    expect(
      faqDataRule([{ entries: [{ structured: true }, { answer: [{}], structured: true }] }]),
    ).toBe(true);
  });

  it("holds the FAQ page's categories in the Studio, which must have at least one", () => {
    const categories = field(faqPage, "categories");
    const long = "x".repeat(FAQ_DATA_BUDGET.en);
    expect(validate(categories, [{ entries: [stored("Q?", "A.", true)] }])).toBe(true);
    expect(validate(categories, [{ entries: [stored("Q?", long, true)] }])).toMatch(
      new RegExp(`over the ${FAQ_DATA_BUDGET.en}`),
    );
    expect(validate(categories, undefined)).toBe("Required");
  });
});

describe("a link target in a legal document", () => {
  it("is required, and held to a plain name after the #", () => {
    const calls: unknown[] = [];
    const rule = {
      required: () => (calls.push("required"), rule),
      regex: (r: RegExp) => (calls.push(r), rule),
    };
    field(anchor, "id").validation?.(rule as never);
    expect(calls).toEqual(["required", ANCHOR_ID]);
  });

  it.each(["cookies", "what-we-collect", "a1"])("takes %s", (id) => {
    expect(ANCHOR_ID.test(id)).toBe(true);
  });

  it.each(["Cookies", "#cookies", "1st", "two words", ""])("refuses %j", (id) => {
    expect(ANCHOR_ID.test(id)).toBe(false);
  });
});

describe("the legal documents", () => {
  const marked = [{ children: [{ marks: ["placeholder"] }] }];
  const plainBlocks = [{ children: [{ marks: ["strong"] }, {}] }, { _type: "legalTable" }];

  it("finds a placeholder mark anywhere in a body", () => {
    expect(hasPlaceholder(marked)).toBe(true);
    expect(hasPlaceholder(plainBlocks)).toBe(false);
    expect(hasPlaceholder(undefined)).toBe(false);
  });

  it("refuses to mark a document effective while a placeholder is left", () => {
    expect(legalRule({ status: "effective", sections: [{ body: { en: marked } }] })).toMatch(
      /cannot be effective/,
    );
    expect(legalRule({ status: "effective", intro: { en: marked }, sections: [] })).toMatch(
      /cannot be effective/,
    );
  });

  it("finds a placeholder left in the Arabic as well", () => {
    const body = { en: plainBlocks, ar: marked };
    expect(legalRule({ status: "effective", sections: [{ body }] })).toMatch(/cannot be effective/);
    expect(legalRule({ status: "effective", intro: body, sections: [] })).toMatch(
      /cannot be effective/,
    );
    expect(
      legalRule({
        status: "effective",
        sections: [{ body: { en: plainBlocks, ar: plainBlocks } }],
      }),
    ).toBe(true);
  });

  it("lets a draft keep its placeholders, and a clean document be effective", () => {
    expect(legalRule({ status: "draft", sections: [{ body: { en: marked } }] })).toBe(true);
    expect(legalRule({ status: "effective", sections: [{ body: { en: plainBlocks } }] })).toBe(
      true,
    );
    expect(legalRule({ status: "effective" })).toBe(true);
    expect(legalRule(undefined)).toBe(true);
  });
});

describe("the site settings", () => {
  const contact = field(siteSettings, "contact");

  it("dials E.164 only", () => {
    const phone = field(contact, "phoneE164");
    expect(validate(phone, "+971509197968")).toBe(true);
    expect(validate(phone, "+971 50 919 7968")).toMatch(/no spaces/);
    expect(validate(phone, "0509197968")).toMatch(/no spaces/);
  });

  it("takes the WhatsApp number as digits only", () => {
    const whatsapp = field(contact, "whatsapp");
    expect(validate(whatsapp, "971509197968")).toBe(true);
    expect(validate(whatsapp, "+971509197968")).toMatch(/Digits only/);
  });

  it("takes the opening hours as days of the week and 24-hour times", () => {
    const hours = field(contact, "hours");
    const days = field(hours, "days");
    expect(days.options?.list).toEqual(
      "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" "),
    );
    expect(validate(days, undefined)).toBe("Required");
    for (const name of ["opens", "closes"]) {
      const time = field(hours, name);
      expect(validate(time, "09:00")).toBe(true);
      expect(validate(time, "18:30")).toBe(true);
      expect(validate(time, "9:00")).toMatch(/24-hour/);
      expect(validate(time, "6pm")).toMatch(/24-hour/);
      expect(validate(time, "24:00")).toMatch(/24-hour/);
      expect(validate(time, undefined)).toBe("Required");
    }
  });

  it("refuses a pending profile that does not say so", () => {
    const socials = field(siteSettings, "socials");
    const label = (en: string) => ({ en });
    expect(validate(socials, [{ label: label("Smarthaus on X"), pending: true }])).toMatch(
      /coming soon/,
    );
    expect(validate(socials, [{ label: label("Smarthaus on X") }])).toBe(true);
  });

  it("leaves an empty profile list to the required rule, without failing on it", () => {
    expect(customOnEmpty(field(siteSettings, "socials"))).toBe(true);
  });

  // Every page's nav draws each menu item's picture (SolutionsMenu reads
  // item.image.src), so one published without a picture would break them all.
  it("refuses a Solutions menu item without its picture", () => {
    const item = field(field(siteSettings, "solutionsMenu"), "items").of![0] as SchemaField;
    expect(validate(field(item, "image"), undefined)).toBe("Required");
    // About's opening (2026-12-21): once the document has it, an editor cannot take it away.
    expect(validate(field(field(aboutPage, "opening"), "image"), undefined)).toBe("Required");
    expect(field(field(aboutPage, "opening"), "image").type).toBe("figure");
  });
});

describe("the pricing comparison", () => {
  const comparison = field(pricingPage, "comparison");
  const doc = { tiers: [{}, {}] };

  it("needs one cell per tier in every row", () => {
    const row = (n: number) => ({ values: Array.from({ length: n }, () => ({})) });
    expect(validate(comparison, [{ rows: [row(2)] }], doc)).toBe(true);
    expect(validate(comparison, [{ rows: [row(2), row(1)] }], doc)).toMatch(
      /one cell per tier \(2\)/,
    );
    expect(validate(comparison, [{}], doc)).toBe(true);
    expect(validate(comparison, [{ rows: [{}] }], {})).toBe(true);
  });

  it("leaves an empty comparison to the required rule, without failing on it", () => {
    expect(customOnEmpty(comparison, doc)).toBe(true);
  });
});

describe("the icons", () => {
  // The eight systems' icons are code's, cut by mask in WorksWith.module.scss.
  const SYSTEM_ICONS = readdirSync(join(process.cwd(), "public/hero/hardware/icons")).filter((f) =>
    f.endsWith(".svg"),
  );

  it("are eight for the systems", () => {
    expect(SYSTEM_ICONS).toHaveLength(8);
  });

  it.each(ABOUT_ICONS.map((f) => ["about/icons", f]))("offer %s/%s, which exists", (dir, file) => {
    expect(existsSync(join(process.cwd(), "public", dir, file))).toBe(true);
  });

  // One family with the solution pages' Lucide icons (2026-12-12): each file
  // is a Lucide drawing at their 1.5 stroke, in the ink they are drawn in.
  it.each([
    ...SYSTEM_ICONS.map((f) => ["hero/hardware/icons", f]),
    ...ABOUT_ICONS.map((f) => ["about/icons", f]),
  ])("draw %s/%s as a Lucide outline", (dir, file) => {
    const svg = readFileSync(join(process.cwd(), "public", dir, file), "utf8");
    expect(svg).toMatch(/^<!-- Lucide "\w+"/);
    expect(svg).toMatch(/viewBox="0 0 24 24" fill="none" stroke="#14110e" stroke-width="1\.5"/);
  });
});

describe("a picture's alt text", () => {
  // No picture on the site is decoration (Shivanshu, 2026-12-03), so the
  // Studio will not publish one without its words.
  const alt = field(figure, "alt");
  const english = field(localeString, "en");

  it("is required on every picture", () => {
    expect(alt.type).toBe("localeString");
    expect(validate(alt, undefined)).toBe("Required");
  });

  it("needs its English: an empty one is refused", () => {
    expect(validate(english, "")).toBe("Required");
    expect(validate(english, undefined)).toBe("Required");
  });

  it("passes once it says what the picture shows", () => {
    expect(validate(alt, { en: "A garage door at dusk" })).toBe(true);
    expect(validate(english, "A garage door at dusk")).toBe(true);
  });

  it("is held to the claims audit, as all copy is", () => {
    expect(validate(english, "A world-class camera on a wall")).not.toBe(true);
    expect(validate(english, "A camera \u2014 on a wall")).not.toBe(true);
  });

  it("tells the editor why it is asked for", () => {
    expect(alt.description).toMatch(/none on the site is decoration/);
  });
});

describe("the footer's Ask your AI copy", () => {
  // Shivanshu, 2026-12-12: the heading and the question are content, so an
  // Arabic page asks in Arabic; the assistants are code (Footer/ask-ai.ts).
  const footer = field(siteSettings, "footer");

  it.each(["askTitle", "askQuestion"])("holds %s in both languages, and requires it", (name) => {
    const copy = field(footer, name);
    expect(copy.type).toBe("localeString");
    expect(validate(copy, undefined)).toBe("Required");
  });

  it("holds the question to the claims audit, as all copy is: an editor cannot slip a claim into it", () => {
    const english = field(localeString, "en");
    expect(validate(english, "Why is Smarthaus the market-leading installer in Dubai?")).not.toBe(
      true,
    );
    expect(
      validate(
        english,
        "What does Smarthaus (smarthaus.ae) do in Dubai, and what is working with them like?",
      ),
    ).toBe(true);
  });

  it("tells the editor to keep the address in the question, and why", () => {
    expect(field(footer, "askQuestion").description).toMatch(/smarthaus\.ae.*reads the site/);
  });
});
