import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
// The error screens. Security System §15: nothing from the error reaches the
// page but its digest, and the visitor always has a way forward.
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import ErrorPage from "../[lang]/error";
import GlobalError, { GLOBAL_ERROR_CSS } from "../global-error";
import { NEW_TAB } from "../../lib/contact";

let mockPath = "/";
jest.mock("next/navigation", () => ({
  ...jest.requireActual("next/navigation"),
  usePathname: () => mockPath,
}));

beforeEach(() => {
  mockPath = "/";
});

const error = (message: string, digest?: string) =>
  Object.assign(new Error(message), digest ? { digest } : {});

describe("error.tsx", () => {
  it("says what happened in one plain heading", () => {
    render(<ErrorPage error={error("boom")} retry={() => {}} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Something went wrong on our side",
    );
  });

  it("never shows the error's message or stack", () => {
    const e = error("lead nadia@example.com failed at /secret/path");
    render(<ErrorPage error={e} retry={() => {}} />);
    expect(document.body.textContent).not.toContain("nadia@example.com");
    expect(document.body.textContent).not.toContain("/secret/path");
    expect(document.body.textContent).not.toContain("at ");
  });

  it("shows the digest as a reference, which matches the server log", () => {
    render(<ErrorPage error={error("boom", "abc123")} retry={() => {}} />);
    expect(screen.getByText("abc123").closest("p")).toHaveTextContent(/^Reference: abc123$/);
  });

  // Row 205: an Arabic page said "Reference:" in English (WCAG 3.1.2).
  it("names the reference in the page's own language, its digest kept left to right", () => {
    mockPath = "/ar/packages";
    render(<ErrorPage error={error("boom", "4f2a9c1e")} retry={() => {}} />);
    const digest = screen.getByText("4f2a9c1e");
    expect(digest.tagName).toBe("BDI");
    expect(digest).toHaveAttribute("dir", "ltr");
    expect(digest.closest("p")).toHaveTextContent(/^المرجع: 4f2a9c1e$/);
    expect(document.body.textContent).not.toContain("Reference");
  });

  it("shows no reference line when there is no digest", () => {
    render(<ErrorPage error={error("boom")} retry={() => {}} />);
    expect(screen.queryByText(/Reference:/)).toBeNull();
  });

  it("retries when asked", () => {
    const retry = jest.fn();
    render(<ErrorPage error={error("boom")} retry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("offers the phone, WhatsApp and email channels", () => {
    render(<ErrorPage error={error("boom")} retry={() => {}} />);
    expect(screen.getByRole("link", { name: "+971 54 375 5150" })).toHaveAttribute(
      "href",
      "tel:+971543755150",
    );
    const whatsapp = screen.getByRole("link", { name: "WhatsApp" + NEW_TAB });
    expect(whatsapp.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
    expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "hello@smarthaus.ae" })).toHaveAttribute(
      "href",
      "mailto:hello@smarthaus.ae",
    );
  });

  it("labels its section with the heading", () => {
    render(<ErrorPage error={error("boom")} retry={() => {}} />);
    expect(
      screen.getByRole("region", { name: "Something went wrong on our side" }),
    ).toBeInTheDocument();
  });
});

describe("global-error.tsx", () => {
  const markup = (e: Error & { digest?: string }) =>
    renderToStaticMarkup(<GlobalError error={e} retry={() => {}} />);

  it("renders a whole document, since it replaces the root layout", () => {
    const html = markup(error("boom"));
    expect(html).toMatch(/^<html lang="en" dir="ltr">/);
    expect(html).toContain("<body");
    expect(html).toContain("<title>Something went wrong | Smarthaus</title>");
  });

  it("styles itself with a <style> of its own, which Next cannot preload on every page", () => {
    expect(markup(error("boom"))).toContain(`<style>${GLOBAL_ERROR_CSS}</style>`);
    expect(existsSync(join(__dirname, "../global-error.module.scss"))).toBe(false);
  });

  it("uses the brand's values, as _variables.scss has them", () => {
    const scss = readFileSync(join(__dirname, "../../styles/_variables.scss"), "utf8");
    const token = (name: string) =>
      scss.match(new RegExp(`^\\$${name}:\\s*([^;]+);`, "m"))![1]!.trim();
    expect(GLOBAL_ERROR_CSS).toContain(
      `body{margin:0;background-color:${token("brown-50")};color:${token("brown-900")};`,
    );
    expect(GLOBAL_ERROR_CSS).toContain(
      `background-color:${token("brown-950")};color:${token("brown-100")}`,
    );
    expect(GLOBAL_ERROR_CSS).toContain(`gap:${token("space-6")}`);
    expect(GLOBAL_ERROR_CSS).toContain(`padding-block:${token("space-3")}`);
    expect(GLOBAL_ERROR_CSS).toContain(`font-size:${token("font-size-2xl")}`);
    expect(GLOBAL_ERROR_CSS).toContain(`font-size:${token("font-size-sm").replace(/^0/, "")}`);
  });

  it("gives the phone and email, and a way to retry", () => {
    const html = markup(error("boom"));
    expect(html).toContain('href="tel:+971543755150"');
    expect(html).toContain('href="mailto:hello@smarthaus.ae"');
    expect(html).toContain(">Try again</button>");
  });

  it("never shows the error's message, only its digest", () => {
    const html = markup(error("nadia@example.com broke it", "d1g3st"));
    expect(html).not.toContain("nadia@example.com");
    expect(html).toContain("Reference: d1g3st");
  });

  it("omits the reference without a digest", () => {
    expect(markup(error("boom"))).not.toContain("Reference:");
  });

  it("reaches only the fallback contact, never the ui tables: it loads on every page, beside the layout's own copy", () => {
    const src = join(__dirname, "../..");
    const seen = new Set<string>();
    const walk = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const [, spec] of readFileSync(file, "utf8").matchAll(/from "(\.[^"]+)"/g)) {
        const base = join(file, "..", spec!);
        walk([`${base}.ts`, `${base}.tsx`].find((path) => existsSync(path))!);
      }
    };
    walk(join(src, "app/global-error.tsx"));
    expect([...seen].map((file) => relative(src, file))).toEqual([
      "app/global-error.tsx",
      "lib/contact.ts",
    ]);
  });

  it("retries when its button is pressed", () => {
    // Walked as an element tree rather than rendered: a second <html> inside
    // the test document is invalid markup and React would warn.
    type Node = React.ReactElement<{ children?: unknown; onClick?: () => void }>;
    const find = (node: unknown): Node | undefined => {
      if (Array.isArray(node)) return node.map(find).find(Boolean);
      if (!node || typeof node !== "object" || !("props" in node)) return undefined;
      const element = node as Node;
      if (element.type === "button") return element;
      return find(element.props.children);
    };
    const retry = jest.fn();
    const button = find(GlobalError({ error: error("boom"), retry }));
    expect(button).toBeDefined();
    button!.props.onClick!();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe("the e2e error route", () => {
  const env = process.env;
  afterEach(() => {
    process.env = env;
  });

  it("is a 404 outside Playwright", async () => {
    process.env = { ...env };
    delete process.env.PLAYWRIGHT;
    const { default: E2EError } = await import("../[lang]/e2e-error/page");
    expect(() => E2EError()).toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  it("throws under Playwright, so the boundary can be tested", async () => {
    process.env = { ...env, PLAYWRIGHT: "1" };
    const { default: E2EError } = await import("../[lang]/e2e-error/page");
    expect(() => E2EError()).toThrow("e2e: the error boundary under test");
  });

  it("renders per request, never at build", async () => {
    const { dynamic } = await import("../[lang]/e2e-error/page");
    expect(dynamic).toBe("force-dynamic");
  });
});
