import { FAQ_PAGE } from "../../../../sanity/seed/faq-page";
import { CONTACT_PAGE } from "../../../../sanity/seed/contact-page";
import CONTACT_ARABIC from "../../../../sanity/seed/ar/contactPage.json";
import ARABIC from "../../../../sanity/seed/ar/faqPage.json";
import { plainAnswer } from "../../../components/Faq/FaqAccordion";
import { FAQ_DATA_BUDGET, faqDataSize } from "../../../lib/faq-data";

const FAQ_CATEGORIES = FAQ_PAGE.categories;

/**
 * The FAQ content is data, and three consumers read it: the ToC rail, the page
 * body, and the FAQPage JSON-LD. The invariants below are the ones that fail
 * silently rather than loudly — a duplicate id produces a page that builds and
 * renders but whose anchors land on the wrong question, and a stray brace
 * produces a schema string with punctuation an answer engine repeats.
 */
describe("FAQ content", () => {
  const allEntries = FAQ_CATEGORIES.flatMap((c) => c.entries);

  it("has unique ids across categories and entries", () => {
    // One namespace: every id becomes a document-level anchor, so a category
    // colliding with a question is as broken as two questions colliding.
    const ids = [...FAQ_CATEGORIES.map((c) => c.id), ...allEntries.map((e) => e.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("leads the free visit with the plain line llms.txt also states (row 108)", () => {
    // Row 94's facts block says the same words; an assistant quoting either
    // page should find one sentence, not two that differ.
    const visit = allEntries.find((entry) => entry.id === "free-visit")!;
    expect(visit.answer[0]).toMatch(
      /^The site visit is free, with no obligation, whether or not you go ahead\. /,
    );
  });

  it("says on both pages that the work is in all seven emirates, as Shivanshu worded it (row 184)", () => {
    // Confirmed and approved word for word, 2026-12-20. The licence has a
    // question of its own, so neither answer speaks of it.
    const category = FAQ_CATEGORIES.findIndex((c) =>
      c.entries.some((entry) => entry.id === "where-you-work"),
    );
    const entry = FAQ_CATEGORIES[category]!.entries.findIndex((e) => e.id === "where-you-work");
    const contact = CONTACT_PAGE.faqs.findIndex(
      (faq) => faq.question === "Do you work outside Dubai?",
    );
    const english = [
      ...FAQ_CATEGORIES[category]!.entries[entry]!.answer,
      CONTACT_PAGE.faqs[contact]!.answer,
    ];
    expect(english).toEqual([
      "Across the UAE. Outside Dubai, we confirm what we can install before we visit.",
      "We work in all seven emirates. Outside Dubai, tell us where the home is and we will confirm what we can install before we visit.",
    ]);
    const arabic = [
      (ARABIC as Record<string, string>)[`categories[${category}].entries[${entry}].answer[0]`],
      (CONTACT_ARABIC as Record<string, string>)[`faqs[${contact}].answer`],
    ];
    expect(arabic).toEqual([
      expect.stringMatching(/^في جميع أنحاء الإمارات\. وخارج دبي، /),
      expect.stringMatching(/^نعمل في الإمارات السبع جميعها\. /),
    ]);
    for (const answer of [...english, ...arabic])
      expect(answer).not.toMatch(/SIRA|licen[cs]e|ترخيص/i);
  });

  it("gives every entry a question and at least one answer paragraph", () => {
    for (const entry of allEntries) {
      expect(entry.question.trim()).not.toBe("");
      expect(entry.answer.length).toBeGreaterThan(0);
      expect(entry.answer.every((p) => p.trim() !== "")).toBe(true);
    }
  });

  it("quotes only the deck's starting prices, and only in the cost answer", () => {
    // Prices are shown from 2026-11-19 (Shivanshu), which reversed "no
    // prices" of 2026-11-04. They are the package deck's, as /pricing shows.
    const priced = allEntries.filter((entry) => /AED|\d,\d{3}/.test(entry.answer.join(" ")));
    expect(priced.map((entry) => entry.id)).toEqual(["system-cost"]);
    expect(priced[0]!.answer.join(" ").match(/AED [\d,]+/g)).toEqual(["AED 16,000", "AED 68,000"]);
  });

  // /pricing comes before every other page (Shivanshu, 2026-12-12): care is a
  // separate annual package chosen after the installation, so no answer may
  // say a year of it comes with the package.
  it("says what /pricing says about care: chosen after the installation, never included", () => {
    const care = allEntries.find((entry) => entry.id === "care-plan-optional")!;
    expect(care.answer.join(" ")).toMatch(
      /^No\. Care is a separate annual package, chosen after the installation rather than bundled into it\./,
    );
    const includesCare = allEntries.filter((entry) =>
      /(first|one) year of (Standard|Premium) Care|Care is included/i.test(entry.answer.join(" ")),
    );
    expect(includesCare).toEqual([]);
  });

  // Shivanshu, 2026-12-13: no warranty from Smarthaus, only what each maker
  // gives. Before, the answer promised 12 months on hardware.
  it("gives each maker's warranty and none of Smarthaus's own", () => {
    const warranty = allEntries.find((entry) => entry.id === "warranty")!;
    expect(warranty.question).toBe("What's the warranty?");
    expect(warranty.answer).toEqual([
      "Each product carries its manufacturer's warranty. Smarthaus doesn't add a warranty of its own.",
    ]);
  });

  it("gives no warranty length, and speaks of a warranty in that one answer only", () => {
    const said = allEntries.filter((entry) =>
      /warrant/i.test(`${entry.question} ${entry.answer.join(" ")}`),
    );
    expect(said.map((entry) => entry.id)).toEqual(["warranty"]);
    expect(said[0]!.answer.join(" ")).not.toMatch(/\d/);
  });

  it("says the same in Arabic, with no warranty length in either kind of digit", () => {
    // Found by id, not position, so a reorder cannot point it at another answer.
    const c = FAQ_CATEGORIES.findIndex((cat) => cat.entries.some((e) => e.id === "warranty"));
    const e = FAQ_CATEGORIES[c]!.entries.findIndex((entry) => entry.id === "warranty");
    const answer = (ARABIC as Record<string, unknown>)[`categories[${c}].entries[${e}].answer[0]`];
    expect(answer).toBe("يأتي كل منتج بضمان الشركة المصنّعة له. ولا تضيف Smarthaus ضمانًا خاصًا بها.");
    expect(answer).not.toMatch(/[\d٠-٩]/);
  });

  it("holds no pending note: every answer was confirmed on 2026-11-19", () => {
    expect(allEntries.filter((entry) => entry.pending).map((entry) => entry.id)).toEqual([]);
    expect(FAQ_PAGE.seo.index).toBe(true);
  });

  it("states the confirmed founding year and the free visit", () => {
    const text = allEntries.flatMap((entry) => entry.answer).join(" ");
    expect(text).toContain("operating since 2019");
    expect(text).not.toMatch(/paid visit|visit is paid|credited in full/);
  });

  it("ticks six core questions for /faq's FAQPage, within its budget", () => {
    // Chosen 2026-12-04: what a reader asks an answer engine first, and the
    // facts the claims audit confirms (where, the free visit, the licence, the
    // fixed price, the deck's range, no lock-in).
    const ticked = allEntries.filter((entry) => entry.structured);
    expect(ticked.map((entry) => entry.id).sort()).toEqual([
      "brand-lock-in",
      "fixed-price",
      "free-visit",
      "licensed",
      "system-cost",
      "where-you-work",
    ]);
    expect(faqDataSize(ticked)).toBeLessThanOrEqual(FAQ_DATA_BUDGET);
  });

  it("strips placeholder braces from the schema text", () => {
    // The braces are a render-time marker, not content. If one reaches the
    // JSON-LD, an answer engine quotes "AED {18,000}" back at a reader.
    for (const entry of allEntries) {
      expect(plainAnswer(entry)).not.toMatch(/[{}]/);
    }
  });

  it("pairs every braced placeholder with a pending note", () => {
    // The note is what tells a reviewer who confirms the fact. A braced value
    // without one is a placeholder nobody is assigned to clear.
    for (const entry of allEntries) {
      if (entry.answer.some((p) => /\{[^}]+\}/.test(p))) {
        expect(entry.pending).toBeDefined();
      }
    }
  });

  it("uses no em dashes in questions, answers or pending notes", () => {
    // The site-wide copy rule, asserted here as well as in e2e/faq.spec.ts so
    // it fails in the unit run rather than only after a build. The content is
    // the likeliest place for one to arrive, because it is pasted in from
    // elsewhere.
    for (const entry of allEntries) {
      const copy = [entry.question, ...entry.answer, entry.pending ?? ""].join(" ");
      expect(copy).not.toContain("—");
    }
    for (const category of FAQ_CATEGORIES) {
      expect(`${category.title} ${category.short ?? ""}`).not.toContain("—");
    }
  });

  it("balances every brace it opens", () => {
    for (const entry of allEntries) {
      for (const paragraph of entry.answer) {
        const opens = (paragraph.match(/\{/g) ?? []).length;
        const closes = (paragraph.match(/\}/g) ?? []).length;
        expect(opens).toBe(closes);
      }
    }
  });
});
