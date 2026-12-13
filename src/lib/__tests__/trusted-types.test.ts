import { serializeJsonLd } from "../../components/Schema/JsonLd";
import { CONSENT_BOOT_SCRIPT } from "../consent-boot";
import { SPLASH_BOOT_SCRIPT } from "../splash-boot";
import { installDefaultPolicy } from "../trusted-types";

type Rules = {
  createScriptURL: (value: string) => string | undefined;
  createHTML: (value: string) => string | undefined;
};

/** Installs the policy on a stand-in for the browser's trustedTypes. */
function boot(existing: unknown = null) {
  const created: { name: string; rules: Rules }[] = [];
  const trustedTypes = {
    defaultPolicy: existing,
    createPolicy: (name: string, rules: Rules) => {
      created.push({ name, rules });
      return rules;
    },
  };
  Object.defineProperty(window, "trustedTypes", { value: trustedTypes, configurable: true });
  installDefaultPolicy();
  return created;
}

afterEach(() => {
  delete (window as { trustedTypes?: unknown }).trustedTypes;
});

describe("Trusted Types' default policy", () => {
  const policy = () => {
    const created = boot();
    expect(created.map(({ name }) => name)).toEqual(["default"]);
    return created[0]!.rules;
  };

  it("passes our own build's files, as Turbopack's runtime loads them", () => {
    const { createScriptURL } = policy();
    for (const url of [
      "/_next/static/chunks/turbopack-2u1d16houkiyo.js",
      `${location.origin}/_next/static/chunks/0a1b.js`,
    ]) {
      expect(createScriptURL(url)).toBe(url);
    }
  });

  it("passes the analytics loaders' origins, and no other", () => {
    const { createScriptURL } = policy();
    expect(createScriptURL("https://www.googletagmanager.com/gtag/js?id=G-TEST")).toBeDefined();
    expect(createScriptURL("https://www.clarity.ms/tag/abc")).toBeDefined();
    expect(createScriptURL("https://scripts.clarity.ms/0.8/clarity.js")).toBeDefined();
    for (const url of [
      "https://evil.example/x.js",
      "https://www.googletagmanager.com.evil.example/x.js",
      "//evil.example/_next/x.js",
      "javascript:alert(1)",
      "data:text/javascript,alert(1)",
      "/api/lead",
      "/_next/../evil.js",
      "not a url at all: \u0000",
      // Throws inside the policy, not just a mismatch: refused all the same.
      "https://[evil.example/x.js",
    ]) {
      expect([url, createScriptURL(url)]).toEqual([url, undefined]);
    }
  });

  it("passes JSON-LD as JsonLd.tsx writes it, React's inert scripts, and no other markup", () => {
    const { createHTML } = policy();
    const jsonLd = serializeJsonLd({ name: "</script><img src=x onerror=alert(1)>" });
    expect(createHTML(jsonLd)).toBe(jsonLd);
    expect(createHTML("<script></script>")).toBe("<script></script>");
    // React writes them into scripts it draws itself, which never run.
    expect(createHTML(CONSENT_BOOT_SCRIPT)).toBe(CONSENT_BOOT_SCRIPT);
    expect(createHTML(SPLASH_BOOT_SCRIPT)).toBe(SPLASH_BOOT_SCRIPT);
    for (const html of [
      "<script>alert(1)</script>",
      "<script></script><img src=x onerror=alert(1)>",
      "<script src=x></script>",
      "<img src=x onerror=alert(1)>",
      JSON.stringify("<img src=x onerror=alert(1)>"),
      "plain words, not JSON",
      `${CONSENT_BOOT_SCRIPT}alert(1)`,
      SPLASH_BOOT_SCRIPT.slice(1),
    ]) {
      expect([html, createHTML(html)]).toEqual([html, undefined]);
    }
  });

  it("leaves a browser without Trusted Types, or one with a default policy already, alone", () => {
    expect(boot({ name: "default" })).toEqual([]);
    delete (window as { trustedTypes?: unknown }).trustedTypes;
    expect(installDefaultPolicy).not.toThrow();
  });

  it("never throws, even when the browser refuses the policy", () => {
    Object.defineProperty(window, "trustedTypes", {
      value: {
        defaultPolicy: null,
        createPolicy: () => {
          throw new TypeError("refused");
        },
      },
      configurable: true,
    });
    expect(installDefaultPolicy).not.toThrow();
  });
});

describe("every inline boot script", () => {
  // An inline script ends at the first `</script`, wherever it is, and `<!--`
  // changes how the parser reads the rest: either leaves a broken script and
  // the rest of it as text (found 2026-12-12, in this file's first draft).
  it.each([
    ["consent", CONSENT_BOOT_SCRIPT],
    ["splash", SPLASH_BOOT_SCRIPT],
  ])("the %s script holds nothing that ends or comments out its element", (_, script) => {
    expect(script).not.toMatch(/<\/script|<!--/i);
    expect(() => new Function(script)).not.toThrow();
  });
});
