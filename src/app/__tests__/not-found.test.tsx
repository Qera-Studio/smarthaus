// The 404s. The particle canvas is decorative and has its own suite
// (ParticleText.test.tsx); here it is stubbed to the real heading it renders,
// which is what a crawler and a screen reader receive.
import type { ElementType } from "react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { screen } from "@testing-library/react";
import { lang } from "next/root-params";
import { renderServer } from "../../__tests__/helpers/server";
import { renderToStaticMarkup } from "react-dom/server";
import NotFound, { generateMetadata } from "../[lang]/not-found";
import GlobalNotFound, {
  metadata as globalMetadata,
  viewport as globalViewport,
} from "../global-not-found";
import { SITE_VIEWPORT } from "../../lib/metadata";

// The address the visitor sees, which the page's links keep the language of.
let mockPath = "/nothing";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

jest.mock("../../components/ParticleText", () => ({
  ParticleText: ({ label, as: Tag }: { label: string; as: ElementType }) => <Tag>{label}</Tag>,
}));

afterEach(() => {
  jest.mocked(lang).mockResolvedValue("en");
  mockPath = "/nothing";
});

describe("not-found", () => {
  it("has one h1, the real text under the decorative canvas", async () => {
    await renderServer(<NotFound />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("404");
  });

  it("says what happened in one plain line", async () => {
    await renderServer(<NotFound />);
    expect(screen.getByText("There is no page at this address.")).toBeInTheDocument();
  });

  // A dead end with one way out until 2026-12-20 (Shivanshu): now home, and
  // the three pages a lost visitor most likely wanted.
  it("offers the way home first, then the packages, the solutions and the contact page", async () => {
    await renderServer(<NotFound />);
    expect(screen.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual(
      [
        ["Back to home", "/"],
        ["Packages", "/packages"],
        // /solutions is a coming-soon page that nothing links to: the homepage's
        // hardware is where every solution has its link.
        ["Solutions", "/#hardware"],
        ["Contact", "/contact"],
      ],
    );
  });

  it("sends Solutions to a place the homepage has", () => {
    const hardware = readFileSync(
      join(__dirname, "../../components/Hardware/Hardware.tsx"),
      "utf8",
    );
    expect(hardware).toContain('id="hardware"');
  });

  it("titles the page and leaves the robots line to the framework", async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toBe("Page not found");
    // Next emits noindex for not-found itself; a second tag was a real bug.
    expect(metadata).not.toHaveProperty("robots");
  });

  it("speaks Arabic under /ar, and every way on stays in Arabic", async () => {
    jest.mocked(lang).mockResolvedValue("ar");
    mockPath = "/ar/nothing";
    expect((await generateMetadata()).title).toBe("الصفحة غير موجودة");
    await renderServer(<NotFound />);
    expect(screen.getByText("لا توجد صفحة على هذا العنوان.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "العودة إلى الرئيسية" })).toHaveAttribute(
      "href",
      "/ar",
    );
    const ways = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(ways).toEqual(["/ar", "/ar/packages", "/ar#hardware", "/ar/contact"]);
  });

  it("contains no em dash", async () => {
    const { container } = await renderServer(<NotFound />);
    expect(container.textContent).not.toContain("—");
  });
});

describe("what lets the 404 render at all", () => {
  // A notFound() thrown under [lang] on request escapes server rendering in Next 16, leaving
  // a shell blank without JavaScript (2026-12-04). So an address no page answers must match
  // no route, and reach global-not-found.tsx, which Next serves before any layout.
  const APP = join(__dirname, "..");
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) return name === "__tests__" ? [] : files(full);
      return /^(layout|page)\.tsx$/.test(name) ? [full] : [];
    });

  it("is no segment on an article's path refusing params it was not built with", () => {
    // An article published after a deploy renders on request, and dynamicParams = false
    // applies to every segment below, so neither the layout above articles nor their route may.
    const read = [join(APP, "[lang]", "layout.tsx"), ...files(join(APP, "[lang]", "blog"))];
    expect(read).toContain(join(APP, "[lang]", "blog", "[slug]", "page.tsx"));
    for (const file of read) {
      expect([file, readFileSync(file, "utf8")]).not.toEqual([
        file,
        expect.stringMatching(/export const dynamicParams\s*=\s*false/),
      ]);
    }
  });

  it("is an unknown solution matching no route, since its slugs are in the code", () => {
    const route = join(APP, "[lang]", "solutions", "[slug]", "page.tsx");
    expect(readFileSync(route, "utf8")).toMatch(/export const dynamicParams\s*=\s*false/);
  });

  it("is no catch-all under [lang], which would take the address from the global 404", () => {
    const catchAll = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (!statSync(full).isDirectory() || name === "__tests__") return [];
        return name.startsWith("[...") || name.startsWith("[[...") ? [full] : catchAll(full);
      });
    expect(catchAll(join(APP, "[lang]"))).toEqual([]);
  });

  it("is switched on in next.config.ts, and the page is there", () => {
    const config = readFileSync(join(APP, "../../next.config.ts"), "utf8");
    expect(config).toMatch(/experimental:\s*\{\s*globalNotFound:\s*true\s*\}/);
    expect(statSync(join(APP, "global-not-found.tsx")).isFile()).toBe(true);
  });
});

describe("the 404 for an address no page answers", () => {
  const markup = () => renderToStaticMarkup(<GlobalNotFound />);
  /** The page as a browser would parse it. */
  const doc = () => new DOMParser().parseFromString(markup(), "text/html");

  it("is a whole document, in English, left to right", () => {
    expect(markup()).toMatch(/^<html lang="en" dir="ltr"><head>/);
    expect(doc().querySelector("body > main")).not.toBeNull();
  });

  it("preloads Manrope's Latin, as next/font did, since it opens in English", () => {
    const fonts = Array.from(doc().querySelectorAll('head link[rel="preload"][as="font"]'));
    expect(fonts.map((link) => link.getAttribute("href"))).toEqual([
      "/fonts/manrope-latin.8bd97e6b.woff2",
    ]);
  });

  it("has one h1, the real text under the decorative canvas", () => {
    // Plain DOM reads: jest-dom's matchers do not take a parsed document's elements.
    const headings = Array.from(doc().querySelectorAll("h1"));
    expect(headings.map((h) => h.textContent)).toEqual(["404"]);
  });

  it("says what happened in both languages, the Arabic marked as Arabic", () => {
    const lines = Array.from(doc().querySelectorAll('[data-not-found="body"]'));
    const said = lines.map((line) => {
      const { lang: language, dir } = line.closest<HTMLElement>("[lang]")!;
      return [line.textContent, language, dir];
    });
    expect(said).toEqual([
      ["There is no page at this address.", "en", "ltr"],
      ["لا توجد صفحة على هذا العنوان.", "ar", "rtl"],
    ]);
  });

  it.each(["/ar/nothing", "/nothing"])(
    "on %s, gives each language its own ways on, in its own language",
    (path) => {
      mockPath = path;
      const links = Array.from(doc().querySelectorAll("a"));
      expect(
        links.map((a) => [
          a.textContent,
          a.getAttribute("href"),
          a.closest<HTMLElement>("[lang]")!.lang,
        ]),
      ).toEqual([
        ["Back to home", "/", "en"],
        ["Packages", "/packages", "en"],
        ["Solutions", "/#hardware", "en"],
        ["Contact", "/contact", "en"],
        ["العودة إلى الرئيسية", "/ar", "ar"],
        ["الباقات", "/ar/packages", "ar"],
        ["الحلول", "/ar#hardware", "ar"],
        ["تواصل معنا", "/ar/contact", "ar"],
      ]);
    },
  );

  it("titles the page and leaves the robots line to the framework", () => {
    expect(globalMetadata.title).toBe("Page not found | Smarthaus");
    expect(globalMetadata).not.toHaveProperty("robots");
  });

  it("paints the browser's chrome as every other page does", () => {
    expect(globalViewport).toBe(SITE_VIEWPORT);
  });

  it("contains no em dash", () => {
    expect(doc().body.textContent).not.toContain("—");
  });
});
