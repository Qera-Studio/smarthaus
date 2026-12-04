// The 404. The particle canvas is decorative and has its own suite
// (ParticleText.test.tsx); here it is stubbed to the real heading it renders,
// which is what a crawler and a screen reader receive.
import type { ElementType } from "react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { screen } from "@testing-library/react";
import { lang } from "next/root-params";
import { renderServer } from "../../__tests__/helpers/server";
import NotFound, { generateMetadata } from "../[lang]/not-found";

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
    expect(screen.getByText("Oops, looks like this page does not exist.")).toBeInTheDocument();
  });

  it("always offers a way home, as the page's only link", async () => {
    await renderServer(<NotFound />);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent("Back to home");
    expect(links[0]).toHaveAttribute("href", "/");
  });

  it("titles the page and leaves the robots line to the framework", async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toBe("Page not found");
    // Next emits noindex for not-found itself; a second tag was a real bug.
    expect(metadata).not.toHaveProperty("robots");
  });

  it("speaks Arabic under /ar, and its way home stays in Arabic", async () => {
    jest.mocked(lang).mockResolvedValue("ar");
    mockPath = "/ar/nothing";
    expect((await generateMetadata()).title).toBe("الصفحة غير موجودة");
    await renderServer(<NotFound />);
    expect(screen.getByText("يبدو أن هذه الصفحة غير موجودة.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "العودة إلى الرئيسية" })).toHaveAttribute(
      "href",
      "/ar",
    );
  });

  it("contains no em dash", async () => {
    const { container } = await renderServer(<NotFound />);
    expect(container.textContent).not.toContain("—");
  });
});

describe("what lets the 404 render at all", () => {
  // Next reads `dynamicParams = false` on any segment as "404 every address
  // not generated", before the layout renders: [...rest] never ran, and every
  // 404 was an empty error shell, blank without JavaScript (2026-12-04).
  const APP = join(__dirname, "../[lang]");
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) return name === "__tests__" ? [] : files(full);
      return /^(layout|page)\.tsx$/.test(name) ? [full] : [];
    });

  it("is no segment under [lang] refusing params it was not built with", () => {
    const read = files(APP);
    expect(read).toContain(join(APP, "layout.tsx"));
    for (const file of read) {
      expect([file, readFileSync(file, "utf8")]).not.toEqual([
        file,
        expect.stringMatching(/export const dynamicParams\s*=\s*false/),
      ]);
    }
  });

  it("is a catch-all that answers every address no page does", () => {
    expect(readFileSync(join(APP, "[...rest]/page.tsx"), "utf8")).toMatch(/notFound\(\)/);
  });
});
