/**
 * @jest-environment node
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { SITE_URL } from "../../components/Schema/schema";
import { getDoc } from "../../sanity/fetch";
import { routes } from "../../sanity/content";
import { SITE_SETTINGS } from "../../../sanity/seed/site-settings";
import { FAQ_PAGE } from "../../../sanity/seed/faq-page";
import { PRICING_PAGE } from "../../../sanity/seed/pricing-page";
import { HOME_PAGE } from "../../../sanity/seed/home-page";
import { formatHours } from "../../lib/hours";
import type { FaqPage, PricingPage } from "../../sanity/types";
import { GET, buildLlmsTxt, faqSentence, packagesLine } from "../llms.txt/route";

/**
 * /llms.txt is a summary for answer engines (llmstxt.org), built from the
 * same content as the site: the brand summary and facts from the site
 * settings, and one line per page that is in search. It may only point at
 * indexable pages (a noindex page is one the site has said is not ready to be
 * quoted), and every fact in it comes from the settings the rest of the site
 * prints (AGENTS.md, claims audit). The seed stands in for the dataset.
 */

let text: string;
let links: string[];

beforeAll(async () => {
  text = await buildLlmsTxt();
  links = Array.from(text.matchAll(/\]\((https?:\/\/[^)]+)\)/g), (m) => m[1]!);
});

const indexable = async () => {
  // Every route: those that are code, and one per article (2026-11-14).
  const docs = await Promise.all(
    (await routes()).map(async (r) => ({ path: r.path, doc: await r.load() })),
  );
  return docs.filter(({ doc }) => doc.seo.index).map(({ path }) => path);
};

describe("llms.txt", () => {
  it("opens with the brand as its one H1 and the summary from the settings", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe("# Smarthaus");
    expect(lines.filter((l) => /^# /.test(l))).toHaveLength(1);
    expect(lines.find((l) => l.startsWith(">"))).toBe(`> ${SITE_SETTINGS.seo.llmsSummary}`);
  });

  it("links to every indexable page and to nothing else", async () => {
    const linked = links.map((link) => new URL(link).pathname);
    expect(linked.sort()).toEqual((await indexable()).sort());
    expect(linked.length).toBeGreaterThanOrEqual(3);
  });

  it("drops a page the moment it leaves search", async () => {
    const seed = jest.requireActual("../../../sanity/seed") as {
      seedDoc: (id: string) => { seo: object };
    };
    jest.mocked(getDoc).mockImplementation(async (id: string) => {
      const doc = seed.seedDoc(id);
      return id === "aboutPage" ? { ...doc, seo: { ...doc.seo, index: false } } : doc;
    });
    try {
      expect(await buildLlmsTxt()).not.toContain(`${SITE_URL}/about`);
    } finally {
      jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
    }
  });

  it("names each page by its own search title and description", () => {
    expect(text).toContain(
      `- [${SITE_SETTINGS.seo.defaultTitle}](${SITE_URL}): ${SITE_SETTINGS.seo.defaultDescription}`,
    );
  });

  it("links on the same origin as the sitemap and the structured data", () => {
    for (const link of links) expect(new URL(link).origin).toBe(SITE_URL);
  });

  it("states the phone and email the rest of the site uses", () => {
    expect(text).toContain(SITE_SETTINGS.contact.phoneE164);
    expect(text).toContain(SITE_SETTINGS.contact.email);
  });

  // Off the site since 2026-12-20 (Shivanshu).
  it("states neither licence number", () => {
    expect(text).not.toMatch(/897839|SSP\d+|trade licence/i);
  });

  it("makes no claim the claims audit forbids", () => {
    // No invented heritage, no superlatives. 2019 is the one confirmed year
    // (Shivanshu, 2026-11-19, AGENTS.md), stated in the FAQ's own words; any
    // other "since <year>" is still an invented claim.
    const forbidden = /years of experience|since (?!2019\b)\d{4}|trusted by|leading|best/i;
    expect(text).not.toMatch(forbidden);
    expect(text).toContain("operating since 2019.");
    expect("operating since 2010").toMatch(forbidden);
    expect("since 20190").toMatch(forbidden);
  });

  it("contains no em dashes", () => {
    expect(text).not.toContain("—");
  });

  it("is served as plain UTF-8 text", async () => {
    const response = await GET();
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(await response.text()).toBe(text);
  });

  it("replaced the static file, so the two cannot disagree", () => {
    expect(existsSync(join(process.cwd(), "public", "llms.txt"))).toBe(false);
  });
});

/** Read the seed through getDoc, with one document changed. */
async function buildWith(id: string, change: (doc: never) => object) {
  const seed = jest.requireActual("../../../sanity/seed") as { seedDoc: (id: string) => object };
  jest.mocked(getDoc).mockImplementation(async (want: string) => {
    const doc = seed.seedDoc(want);
    return want === id ? change(structuredClone(doc) as never) : doc;
  });
  try {
    return await buildLlmsTxt();
  } finally {
    jest.mocked(getDoc).mockImplementation(async (want: string) => seed.seedDoc(want));
  }
}

describe("llms.txt: the facts block (checklist 94)", () => {
  const facts = () => text.slice(text.indexOf("## Facts"), text.indexOf("## Pages"));

  it("sits under its own heading, after the summary and before the pages", () => {
    const at = (s: string) => text.indexOf(s);
    expect(at("## Facts")).toBeGreaterThan(at("> "));
    expect(at("## Pages")).toBeGreaterThan(at("## Facts"));
    expect(text.match(/^## Facts$/gm)).toHaveLength(1);
  });

  it("states the free visit in the words agreed with the FAQ", () => {
    expect(facts()).toContain(
      "\n- The site visit is free, with no obligation, whether or not you go ahead.\n",
    );
  });

  it("states the packages in the agreed line, from the pricing document", () => {
    expect(facts()).toContain(
      "\n- Four packages, each with installation and configuration included, starting at AED 16,000 (Starter), AED 25,000 (Aura), AED 42,000 (Elevate) and AED 68,000 (Luxe).\n",
    );
  });

  it("states the area in the FAQ's whole answer, so the two cannot disagree", () => {
    const entry = FAQ_PAGE.categories
      .flatMap((c) => c.entries)
      .find((e) => e.id === "where-you-work")!;
    expect(facts()).toContain(`\n- Area: ${entry.answer[0]}\n`);
  });

  it("follows the area changed in the Studio, what comes after the first sentence included", async () => {
    const answer = "Across the UAE. Outside Dubai, we confirm what we can install before we visit.";
    const changed = await buildWith("faqPage", (doc: FaqPage) => {
      const entries = doc.categories.flatMap((c) => c.entries);
      entries.find((e) => e.id === "where-you-work")!.answer = [answer];
      return doc;
    });
    expect(changed).toContain(`\n- Area: ${answer}\n`);
  });

  it("states the hours from the site settings, as the footer shows them", () => {
    expect(facts()).toContain(`\n- Hours: ${formatHours(SITE_SETTINGS.contact.hours)}\n`);
    expect(facts()).toContain("- Hours: Monday to Saturday, 9am to 6pm\n");
  });

  it("states the founding year in the FAQ's own sentence", () => {
    expect(facts()).toContain(
      "\n- Smarthaus is the home division of Maple Technologies Security Systems LLC, a SIRA-licensed Dubai company operating since 2019.\n",
    );
  });

  it("states the rating and the projects from the homepage's proofs, and no proof without a figure", () => {
    expect(facts()).toContain("\n- 4.8 on Google reviews\n");
    expect(facts()).toContain("\n- 182+ Dubai projects\n");
    for (const proof of HOME_PAGE.hero.proof.filter((p) => !/\d/.test(p))) {
      expect(facts()).not.toContain(`- ${proof}\n`);
    }
  });

  it("follows a price changed in the Studio, with nothing to edit here", async () => {
    const changed = await buildWith("pricingPage", (doc: PricingPage) => {
      doc.tiers[0]!.price = 17500;
      return doc;
    });
    expect(changed).toContain("starting at AED 17,500 (Starter), AED 25,000 (Aura)");
  });

  it("follows the hours changed in the Studio", async () => {
    const changed = await buildWith("siteSettings", (doc: typeof SITE_SETTINGS) => {
      doc.contact.hours = { ...doc.contact.hours, closes: "19:00" };
      return doc;
    });
    expect(changed).toContain("- Hours: Monday to Saturday, 9am to 7pm\n");
  });

  it("fails the build, rather than state nothing, once the free-visit entry is gone", async () => {
    await expect(
      buildWith("faqPage", (doc: FaqPage) => {
        for (const c of doc.categories) c.entries = c.entries.filter((e) => e.id !== "free-visit");
        return doc;
      }),
    ).rejects.toThrow('the FAQ has no sentence 0 in "free-visit"');
  });
});

describe("faqSentence", () => {
  const faq = (answer: string[]) =>
    ({
      ...FAQ_PAGE,
      categories: [
        { id: "a", title: "A", entries: [{ id: "other", question: "?", answer: ["Other."] }] },
        { id: "b", title: "B", entries: [{ id: "wanted", question: "?", answer }] },
      ],
    }) as FaqPage;

  it("finds the entry by its id in any category", () => {
    expect(faqSentence(faq(["First one. Second one."]), "wanted", 0)).toBe("First one.");
  });

  it("takes the sentence asked for, its full stop kept", () => {
    expect(faqSentence(faq(["No. It is Maple's, since 2019. Same team."]), "wanted", 1)).toBe(
      "It is Maple's, since 2019.",
    );
  });

  it("takes the whole first paragraph when no sentence is asked for", () => {
    expect(faqSentence(faq(["One. Two.", "Three."]), "wanted")).toBe("One. Two.");
    expect(() => faqSentence(faq([]), "wanted")).toThrow('"wanted"');
    expect(() => faqSentence(faq(["One."]), "missing")).toThrow('"missing"');
  });

  it("reads only the first paragraph", () => {
    expect(() => faqSentence(faq(["One."]), "wanted", 1)).toThrow('no sentence 1 in "wanted"');
    expect(() => faqSentence(faq(["One.", "Two."]), "wanted", 1)).toThrow();
  });

  it("does not split inside a sentence at a comma or a figure", () => {
    expect(faqSentence(faq(["Within 48 hours, or 2.5 days at most."]), "wanted", 0)).toBe(
      "Within 48 hours, or 2.5 days at most.",
    );
  });

  it("throws for an id the FAQ does not have, and for an empty answer", () => {
    expect(() => faqSentence(faq(["One."]), "missing", 0)).toThrow('"missing"');
    expect(() => faqSentence(faq([]), "wanted", 0)).toThrow('"wanted"');
  });
});

describe("packagesLine", () => {
  const tiers = PRICING_PAGE.tiers;
  const withInstallation = (values: { included: boolean }[]) =>
    ({
      ...PRICING_PAGE,
      comparison: [
        { id: "devices", title: "Devices", rows: [] },
        {
          id: "service",
          title: "Service",
          rows: [
            {
              id: "installation",
              feature: "Installation and configuration",
              description: "",
              values,
            },
          ],
        },
      ],
    }) as PricingPage;

  it("is the agreed line for the seed", () => {
    expect(packagesLine(PRICING_PAGE)).toBe(
      "Four packages, each with installation and configuration included, starting at AED 16,000 (Starter), AED 25,000 (Aura), AED 42,000 (Elevate) and AED 68,000 (Luxe).",
    );
  });

  it("says nothing of installation when one package does not include it", () => {
    const line = packagesLine(withInstallation(tiers.map((_, i) => ({ included: i !== 2 }))));
    expect(line).toBe(
      "Four packages, starting at AED 16,000 (Starter), AED 25,000 (Aura), AED 42,000 (Elevate) and AED 68,000 (Luxe).",
    );
  });

  it("says nothing of installation when the row is gone, or covers fewer packages", () => {
    expect(packagesLine({ ...PRICING_PAGE, comparison: [] })).not.toContain("installation");
    expect(packagesLine(withInstallation([{ included: true }]))).not.toContain("installation");
  });

  it("does not take a device row ticked everywhere for the installation", () => {
    const page = withInstallation([]);
    page.comparison[0]!.rows = [
      {
        id: "cctv",
        feature: "CCTV cameras",
        description: "",
        values: tiers.map(() => ({ included: true })),
      },
    ];
    expect(packagesLine(page)).not.toMatch(/cctv|installation/i);
  });

  it("counts the packages in words, and in figures past nine", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ ...tiers[0]!, name: `P${i}` }));
    expect(packagesLine({ ...PRICING_PAGE, tiers: tiers.slice(0, 3) })).toMatch(
      /^Three packages, /,
    );
    expect(packagesLine({ ...PRICING_PAGE, tiers: many, comparison: [] })).toMatch(
      /^10 packages, /,
    );
  });

  it("reads one package as one, with its price alone", () => {
    expect(packagesLine({ ...PRICING_PAGE, tiers: tiers.slice(0, 1), comparison: [] })).toBe(
      "One package, starting at AED 16,000 (Starter).",
    );
  });

  it("writes prices with a thousands comma, never a currency symbol", () => {
    const line = packagesLine({
      ...PRICING_PAGE,
      tiers: [{ ...tiers[0]!, price: 1250000 }, tiers[1]!],
      comparison: [],
    });
    expect(line).toBe("Two packages, starting at AED 1,250,000 (Starter) and AED 25,000 (Aura).");
  });
});
