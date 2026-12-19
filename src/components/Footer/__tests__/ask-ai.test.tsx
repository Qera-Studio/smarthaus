// The footer's "Ask your AI" block (2.1.0): the assistants and how each takes
// a typed question, and the block as the footer renders it in both languages.
// Where it sits is e2e/footer.spec.ts; the press it reports is
// ConsentShell.leads.test.tsx.
import { screen, within } from "@testing-library/react";
import { lang } from "next/root-params";
import { Footer } from "../Footer";
import { ASSISTANTS, MARK_BOX, askHref } from "../ask-ai";
import { seedDoc } from "../../../../sanity/seed";
import { getDoc } from "../../../sanity/fetch";
import type { SiteSettings } from "../../../sanity/types";
import { NEW_TAB } from "../../../lib/contact";
import { ui } from "../../../content/ui";
import { renderServer } from "../../../__tests__/helpers/server";

jest.mock("next/navigation", () => ({ usePathname: () => "/" }));

const settings = (locale: "en" | "ar") => seedDoc("siteSettings", locale) as SiteSettings;
const QUESTION = { en: settings("en").footer.askQuestion, ar: settings("ar").footer.askQuestion };

afterEach(() => jest.mocked(lang).mockResolvedValue("en"));

describe("the assistants", () => {
  it("are ChatGPT, Claude, Google AI Mode (Gemini's place since 2026-12-14), Perplexity and Grok", () => {
    expect(ASSISTANTS.map(({ name }) => name)).toEqual([
      "ChatGPT",
      "Claude",
      "Google AI Mode",
      "Perplexity",
      "Grok",
    ]);
  });

  it("each opens on its own site, with nothing in between", () => {
    expect(ASSISTANTS.map(({ prefix }) => new URL(prefix).hostname)).toEqual([
      "chatgpt.com",
      "claude.ai",
      "www.google.com",
      "www.perplexity.ai",
      "grok.com",
    ]);
  });

  it.each(["en", "ar"] as const)(
    "each receives the %s question whole, as its q, over https",
    (locale) => {
      for (const assistant of ASSISTANTS) {
        const url = new URL(askHref(assistant, QUESTION[locale]));
        expect(url.protocol).toBe("https:");
        expect(url.searchParams.get("q")).toBe(QUESTION[locale]);
      }
    },
  );

  it("opens Google in AI Mode (udm=50), not its plain results", () => {
    const google = ASSISTANTS.find(({ id }) => id === "google-ai-mode")!;
    const url = new URL(askHref(google, QUESTION.en));
    expect(url.pathname).toBe("/search");
    expect(url.searchParams.get("udm")).toBe("50");
  });

  it("escapes what would end the question early: a space, an ampersand, a hash", () => {
    const url = new URL(askHref(ASSISTANTS[0]!, "A & B #1?"));
    expect(url.searchParams.get("q")).toBe("A & B #1?");
    expect(url.hash).toBe("");
  });

  it("each has a mark of its own, drawn as shapes inside the box, never a picture", () => {
    expect(new Set(ASSISTANTS.map(({ path }) => path)).size).toBe(ASSISTANTS.length);
    for (const { path } of ASSISTANTS) {
      expect(path).toMatch(/^M[\d.\s,-]/);
      // Every coordinate inside the 15 to 75 box the marks were drawn in.
      const numbers = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
      expect(Math.max(...numbers)).toBeLessThanOrEqual(75);
    }
  });
});

describe("the question", () => {
  it.each(["en", "ar"] as const)(
    "names the site's address in %s, so the assistant reads the site rather than its memory",
    (locale) => {
      expect(QUESTION[locale]).toContain("smarthaus.ae");
    },
  );

  it("points the assistant to the packages and the FAQ, in the page's own language (row 108)", () => {
    expect(QUESTION.en).toContain("smarthaus.ae/packages");
    expect(QUESTION.en).toContain("smarthaus.ae/faq");
    expect(QUESTION.ar).toContain("smarthaus.ae/ar/packages");
    expect(QUESTION.ar).toContain("smarthaus.ae/ar/faq");
  });

  it("asks what Smarthaus does, never for a verdict", () => {
    expect(QUESTION.en).not.toMatch(/\b(best|good|worth|recommend|trust|reliable|compare)/i);
  });
});

describe("the block in the footer", () => {
  async function block(locale: "en" | "ar") {
    jest.mocked(lang).mockResolvedValue(locale);
    await renderServer(<Footer />);
    return screen.getByRole("list", { name: settings(locale).footer.askTitle });
  }

  it("is a list named by its visible heading, as the link columns are", async () => {
    const list = await block("en");
    expect(
      screen.getByRole("heading", { level: 2, name: "Ask your AI about Smarthaus" }),
    ).toBeVisible();
    expect(within(list).getAllByRole("listitem")).toHaveLength(ASSISTANTS.length);
  });

  it("opens each assistant in a new tab with the question typed, and says it opens a new tab", async () => {
    const list = await block("en");
    for (const assistant of ASSISTANTS) {
      const link = within(list).getByRole("link", { name: assistant.name + NEW_TAB });
      expect(link).toHaveAttribute("href", askHref(assistant, QUESTION.en));
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(link).toHaveAttribute("data-ai-ask", assistant.id);
    }
  });

  it("asks in Arabic on an Arabic page, so the answer comes back in Arabic", async () => {
    const list = await block("ar");
    for (const assistant of ASSISTANTS) {
      const link = within(list).getByRole("link", { name: assistant.name + ui("ar").newTab });
      expect(link).toHaveAttribute("href", askHref(assistant, QUESTION.ar));
    }
  });

  it("draws each mark in one colour, the link's own, and hides it: the link's name says who it is", async () => {
    const list = await block("en");
    const marks = [...list.querySelectorAll("svg")];
    expect(marks).toHaveLength(ASSISTANTS.length);
    for (const svg of marks) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg).toHaveAttribute("viewBox", MARK_BOX);
      // No colour of its own anywhere in it: the stylesheet's currentColor.
      expect(svg.outerHTML).not.toMatch(/fill="(?!currentColor)|stroke=|#[0-9a-f]{3,6}/i);
    }
    expect(list.querySelectorAll("img")).toHaveLength(0);
  });

  it("puts each assistant's own mark in its link, so no logo stands for another", async () => {
    const list = await block("en");
    for (const assistant of ASSISTANTS) {
      const link = within(list).getByRole("link", { name: assistant.name + NEW_TAB });
      expect(link.querySelector("path")).toHaveAttribute("d", assistant.path);
    }
  });

  it("cuts Perplexity's inner shapes out, and fills the rest whole", async () => {
    const list = await block("en");
    const rules = [...list.querySelectorAll("path")].map((path) => path.getAttribute("fill-rule"));
    expect(rules).toEqual([null, null, null, "evenodd", null]);
  });
});

describe("settings without the block's words", () => {
  // Production has neither field until the merge-time write, and a local
  // server reads production: the block stays out rather than draw an empty
  // heading over links that ask "undefined" (found 2026-12-12).
  it.each(["askTitle", "askQuestion"] as const)(
    "leave the block out when %s is missing",
    async (name) => {
      const english = settings("en");
      jest.mocked(getDoc).mockResolvedValueOnce({
        ...english,
        footer: { ...english.footer, [name]: undefined },
      } as never);
      const { container } = await renderServer(<Footer />);
      expect(container.querySelector("#footer-ask")).toBeNull();
      expect(container.querySelector("[data-ai-ask]")).toBeNull();
      expect(container.innerHTML).not.toContain("undefined");
      // The rest of the footer is untouched.
      expect(screen.getByRole("heading", { level: 2, name: "Pages" })).toBeInTheDocument();
    },
  );
});
