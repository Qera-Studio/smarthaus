import { FAQ_DATA_BUDGET, faqData, faqDataSize, plainText } from "../faq-data";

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
  it("counts the FAQPage exactly as it is serialised", () => {
    const entries = [{ question: "Q?", answer: ["A."] }];
    expect(faqDataSize(entries)).toBe(JSON.stringify(faqData(entries)).length);
  });

  it("grows with every question, so the budget is a real limit", () => {
    const one = [{ question: "Q?", answer: ["A."] }];
    expect(faqDataSize([...one, ...one])).toBeGreaterThan(faqDataSize(one));
  });

  it("leaves the page's other JSON-LD room under SEO System §9's 4 KB", () => {
    // The site's graph and /faq's page graph came to 2,266 on 2026-12-04;
    // metadata.spec.ts measures the real page.
    expect(FAQ_DATA_BUDGET + 2266).toBeLessThan(4096);
  });
});
