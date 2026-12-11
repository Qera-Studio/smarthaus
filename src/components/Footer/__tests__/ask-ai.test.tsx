// The footer's "Ask your AI" block (2.1.0): the assistants and how each takes
// a typed question, and the block as the footer renders it in both languages.
// Where it sits is e2e/footer.spec.ts; the press it reports is
// ConsentShell.leads.test.tsx.
import { existsSync } from "node:fs";
import path from "node:path";
import { screen, within } from "@testing-library/react";
import { lang } from "next/root-params";
import { Footer } from "../Footer";
import { ASSISTANTS, askHref } from "../ask-ai";
import { seedDoc } from "../../../../sanity/seed";
import type { SiteSettings } from "../../../sanity/types";
import { NEW_TAB } from "../../../lib/contact";
import { ui } from "../../../content/ui";
import { renderServer } from "../../../__tests__/helpers/server";

jest.mock("next/navigation", () => ({ usePathname: () => "/" }));

const settings = (locale: "en" | "ar") => seedDoc("siteSettings", locale) as SiteSettings;
const QUESTION = { en: settings("en").footer.askQuestion, ar: settings("ar").footer.askQuestion };

afterEach(() => jest.mocked(lang).mockResolvedValue("en"));

describe("the assistants", () => {
  it("are ChatGPT, Claude, Perplexity and Google's AI Mode, and not Gemini, whose address takes no question", () => {
    expect(ASSISTANTS.map(({ id }) => id)).toEqual(["chatgpt", "claude", "perplexity", "google"]);
    expect(ASSISTANTS.map(({ prefix }) => prefix).join(" ")).not.toMatch(/gemini/);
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

  it("sends Google's to AI Mode, not to its ordinary results", () => {
    const google = ASSISTANTS.find(({ id }) => id === "google")!;
    expect(new URL(askHref(google, "x")).searchParams.get("udm")).toBe("50");
  });

  it("escapes what would end the question early: a space, an ampersand, a hash", () => {
    const url = new URL(askHref(ASSISTANTS[0]!, "A & B #1?"));
    expect(url.searchParams.get("q")).toBe("A & B #1?");
    expect(url.hash).toBe("");
  });

  it("each has its icon in public/ai, under its own id", () => {
    for (const { id } of ASSISTANTS)
      expect(existsSync(path.join(process.cwd(), "public", "ai", `${id}.svg`))).toBe(true);
  });
});

describe("the question", () => {
  it.each(["en", "ar"] as const)(
    "names the site's address in %s, so the assistant reads the site rather than its memory",
    (locale) => {
      expect(QUESTION[locale]).toContain("smarthaus.ae");
    },
  );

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
    expect(screen.getByRole("heading", { level: 2, name: "Ask your AI about us" })).toBeVisible();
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

  it("draws each icon sized and lazy, named for the assistant, so nothing shifts and nothing preloads", async () => {
    const list = await block("en");
    const icons = list.querySelectorAll("img");
    expect([...icons].map((img) => img.getAttribute("alt"))).toEqual(
      ASSISTANTS.map(({ name }) => name),
    );
    for (const img of icons) {
      expect(img).toHaveAttribute("width", "16");
      expect(img).toHaveAttribute("height", "16");
      expect(img).toHaveAttribute("loading", "lazy");
    }
  });
});
