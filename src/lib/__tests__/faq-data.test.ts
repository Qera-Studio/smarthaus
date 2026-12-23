import {
  FAQ_DATA_BUDGET,
  faqData,
  faqDataSize,
  markedUp,
  plainText,
  SOLUTION_FAQ_BUDGET,
  withinBudget,
} from "../faq-data";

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
});

describe("withinBudget", () => {
  const question = (n: number, bytes: number) => ({
    question: `Q${n}?`,
    answer: ["x".repeat(bytes)],
  });

  it("keeps every entry while they fit, in order", () => {
    const entries = [question(1, 100), question(2, 100)];
    expect(withinBudget(entries, "en")).toEqual(entries);
    expect(withinBudget([], "ar")).toEqual([]);
  });

  it("stops at the first entry that would take the FAQPage over the budget, and keeps nothing after it", () => {
    const part = Math.floor(FAQ_DATA_BUDGET.en / 2.5);
    const entries = [question(1, part), question(2, part), question(3, part), question(4, 10)];
    const kept = withinBudget(entries, "en");
    expect(kept).toEqual(entries.slice(0, 2));
    expect(faqDataSize(kept)).toBeLessThanOrEqual(FAQ_DATA_BUDGET.en);
    expect(faqDataSize(entries.slice(0, 3))).toBeGreaterThan(FAQ_DATA_BUDGET.en);
  });

  it("takes an entry that lands exactly on its language's budget, Arabic's the smaller", () => {
    // An Arabic page's own JSON-LD is the heavier, so its questions get less room.
    expect(FAQ_DATA_BUDGET.ar).toBeLessThan(FAQ_DATA_BUDGET.en);
    const empty = faqDataSize([question(1, 0)]);
    const exact = [question(1, FAQ_DATA_BUDGET.en - empty)];
    expect(faqDataSize(exact)).toBe(FAQ_DATA_BUDGET.en);
    expect(withinBudget(exact, "en")).toEqual(exact);
    expect(withinBudget(exact, "ar")).toEqual([]);
  });

  it("counts Arabic in bytes, so fewer of its questions fit than their letters suggest", () => {
    const letters = Math.floor(FAQ_DATA_BUDGET.ar / 4.5);
    const arabic = (n: number) => ({ question: `س${n}؟`, answer: ["ب".repeat(letters)] });
    const english = (n: number) => ({ question: `Q${n}?`, answer: ["b".repeat(letters)] });
    const four = [1, 2, 3, 4];
    expect(withinBudget(four.map(english), "ar")).toHaveLength(3);
    expect(withinBudget(four.map(arabic), "ar")).toHaveLength(1);
  });
});

describe("a solution page's budget", () => {
  const question = (n: number, bytes: number) => ({
    question: `Q${n}?`,
    answer: ["x".repeat(bytes)],
  });

  it("is smaller than /faq's and /contact's in each language, for the page's Service node", () => {
    expect(SOLUTION_FAQ_BUDGET.en).toBeLessThan(FAQ_DATA_BUDGET.en);
    expect(SOLUTION_FAQ_BUDGET.ar).toBeLessThan(FAQ_DATA_BUDGET.ar);
  });

  it("is the one withinBudget holds to when a page gives it", () => {
    const empty = faqDataSize([question(1, 0)]);
    const one = [question(1, SOLUTION_FAQ_BUDGET.en - empty + 1)];
    expect(withinBudget(one, "en")).toEqual(one);
    expect(withinBudget(one, "en", SOLUTION_FAQ_BUDGET)).toEqual([]);
  });
});

describe("markedUp", () => {
  it("leaves a pending question out and keeps the rest in order", () => {
    const entries = [
      { question: "A?", answer: ["Yes."] },
      { question: "B?", answer: ["{Soon}."], pending: "Waiting on the figure" },
      { question: "C?", answer: ["No."] },
    ];
    expect(markedUp(entries, "en").map((e) => e.question)).toEqual(["A?", "C?"]);
  });

  it("holds to the budget it is given", () => {
    const long = { question: "A?", answer: ["x".repeat(SOLUTION_FAQ_BUDGET.ar)] };
    expect(markedUp([long], "ar")).toEqual([long]);
    expect(markedUp([long], "ar", SOLUTION_FAQ_BUDGET)).toEqual([]);
  });
});
