import { FAQ_DATA_BUDGET, faqData, faqDataSize, plainText, withinBudget } from "../faq-data";

describe("faqData", () => {
  it("is one FAQPage, a Question and its Answer per entry, in order", () => {
    expect(
      faqData([
        { question: "Where do you work?", answer: ["Across Dubai."] },
        { question: "Is the price fixed?", answer: ["Yes.", "Always."] },
      ]),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "Where do you work?",
          acceptedAnswer: { "@type": "Answer", text: "Across Dubai." },
        },
        {
          "@type": "Question",
          name: "Is the price fixed?",
          acceptedAnswer: { "@type": "Answer", text: "Yes. Always." },
        },
      ],
    });
  });

  it("is an empty list for no entries, which the pages do not render", () => {
    expect(faqData([]).mainEntity).toEqual([]);
  });
});

describe("plainText", () => {
  it("joins the paragraphs with a space and strips placeholder braces", () => {
    expect(plainText(["From AED {18,000}.", "Fixed after the visit."])).toBe(
      "From AED 18,000. Fixed after the visit.",
    );
  });
});

describe("faqDataSize", () => {
  it("counts the FAQPage exactly as it is serialised, in bytes", () => {
    const entries = [{ question: "Q?", answer: ["A."] }];
    expect(faqDataSize(entries)).toBe(JSON.stringify(faqData(entries)).length);
    // An Arabic letter is two bytes, which a count of characters missed (row 237):
    // five of them here, the question mark (؟) among them.
    const arabic = [{ question: "س؟", answer: ["نعم."] }];
    expect(faqDataSize(arabic)).toBe(JSON.stringify(faqData(arabic)).length + 5);
  });

  it("grows with every question, so the budget is a real limit", () => {
    const one = [{ question: "Q?", answer: ["A."] }];
    expect(faqDataSize([...one, ...one])).toBeGreaterThan(faqDataSize(one));
  });

  it("leaves the page's other JSON-LD room under SEO System §9's 4 KB", () => {
    // The business's graph and /ar/faq's page graph came to 2,590 bytes on
    // 2026-12-22; metadata.spec.ts measures every real page.
    expect(FAQ_DATA_BUDGET + 2590).toBeLessThan(4096);
  });
});

describe("withinBudget", () => {
  const question = (n: number, bytes: number) => ({
    question: `Q${n}?`,
    answer: ["x".repeat(bytes)],
  });

  it("keeps every entry while they fit, in order", () => {
    const entries = [question(1, 100), question(2, 100)];
    expect(withinBudget(entries)).toEqual(entries);
    expect(withinBudget([])).toEqual([]);
  });

  it("stops at the first entry that would take the FAQPage over the budget, and keeps nothing after it", () => {
    const entries = [question(1, 550), question(2, 550), question(3, 550), question(4, 10)];
    const kept = withinBudget(entries);
    expect(kept).toEqual(entries.slice(0, 2));
    expect(faqDataSize(kept)).toBeLessThanOrEqual(FAQ_DATA_BUDGET);
    expect(faqDataSize(entries.slice(0, 3))).toBeGreaterThan(FAQ_DATA_BUDGET);
  });

  it("takes an entry that lands exactly on the budget", () => {
    const empty = faqDataSize([question(1, 0)]);
    const exact = [question(1, FAQ_DATA_BUDGET - empty)];
    expect(faqDataSize(exact)).toBe(FAQ_DATA_BUDGET);
    expect(withinBudget(exact)).toEqual(exact);
  });

  it("counts Arabic in bytes, so fewer of its questions fit than their letters suggest", () => {
    const arabic = (n: number) => ({ question: `س${n}؟`, answer: ["ب".repeat(350)] });
    const english = (n: number) => ({ question: `Q${n}?`, answer: ["b".repeat(350)] });
    const four = [1, 2, 3, 4];
    expect(withinBudget(four.map(english))).toHaveLength(3);
    expect(withinBudget(four.map(arabic))).toHaveLength(1);
  });
});
