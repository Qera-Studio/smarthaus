/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { COLLECT, routesFrom, verdict } from "../../e2e/live-site";

const ROOT = path.resolve(__dirname, "..", "..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

describe("the live console check", () => {
  it("opens every page the sitemap lists, in both languages, at the base it is given", () => {
    const xml = `<urlset><url><loc>https://smarthaus.ae</loc>
      <xhtml:link rel="alternate" hreflang="ar" href="https://smarthaus.ae/ar"/></url>
      <url><loc>https://smarthaus.ae/pricing</loc>
      <xhtml:link rel="alternate" hreflang="ar" href="https://smarthaus.ae/ar/pricing"/>
      <xhtml:link rel="alternate" hreflang="en" href="https://smarthaus.ae/pricing"/></url></urlset>`;
    expect(routesFrom(xml, "https://preview.example")).toEqual([
      "https://preview.example/",
      "https://preview.example/ar",
      "https://preview.example/pricing",
      "https://preview.example/ar/pricing",
    ]);
  });

  it("answers every call that would record a visit, and none of the tags themselves", () => {
    for (const url of [
      "https://region1.google-analytics.com/g/collect?v=2&tid=G-X",
      "https://region1.analytics.google.com/g/collect?v=2",
      "https://k.clarity.ms/collect",
      "https://c.bing.com/c.gif",
    ]) {
      expect([url, COLLECT.test(url)]).toEqual([url, true]);
    }
    for (const url of [
      "https://www.googletagmanager.com/gtag/js?id=G-X",
      "https://www.clarity.ms/tag/abc",
      "https://scripts.clarity.ms/0.8/clarity.js",
      "https://smarthaus.ae/contact",
    ]) {
      expect([url, COLLECT.test(url)]).toEqual([url, false]);
    }
  });
});

describe("what a pass over the live site may send", () => {
  it("answers a call that would record a visit here, whatever its method", () => {
    expect(verdict("POST", "https://k.clarity.ms/collect")).toBe("answer");
    expect(verdict("GET", "https://region1.google-analytics.com/g/collect?v=2")).toBe("answer");
  });

  it("sends every read, the tags themselves included", () => {
    expect(verdict("GET", "https://smarthaus.ae/contact")).toBe("send");
    expect(verdict("HEAD", "https://smarthaus.ae/")).toBe("send");
    expect(verdict("GET", "https://scripts.clarity.ms/0.8/clarity.js")).toBe("send");
  });

  it("drops the browser's own CSP report, which the console shows anyway", () => {
    expect(verdict("POST", "https://smarthaus.ae/api/csp-report")).toBe("drop");
  });

  it("refuses anything else that writes: a form, a server action, the chat, a beacon", () => {
    for (const [method, url] of [
      ["POST", "https://smarthaus.ae/contact"],
      ["POST", "https://smarthaus.ae/"],
      ["POST", "https://smarthaus.ae/api/chat"],
      ["PUT", "https://smarthaus.ae/api/chat"],
      ["DELETE", "https://smarthaus.ae/api/chat"],
      ["POST", "https://smarthaus.ae/cdn-cgi/rum"],
      ["POST", "https://smarthaus.ae/api/csp-report/extra"],
    ]) {
      expect([method, url, verdict(method!, url!)]).toEqual([method, url, "refuse"]);
    }
  });

  it("holds the console pass to the same rules", () => {
    const script = read("scripts/live-console.mjs");
    expect(script).toContain('import { routesFrom, verdict } from "../e2e/live-site.ts";');
    expect(script).toContain('context.route("**/*"');
    expect(script).toContain("failures += refused.length;");
  });
});

describe("the live projects", () => {
  const config = read("playwright.config.ts");

  it("are the only projects when E2E_LIVE is set, so no form test can reach the live site", () => {
    expect(config).toMatch(
      /export default LIVE\n {2}\? defineConfig\(\{\n {6}\.\.\.config,\n {6}use: \{ \.\.\.config\.use, baseURL: LIVE \},\n {6}projects: \["Desktop Chrome", "iPhone 17"\]\.map/,
    );
    expect(config).toContain("grep: /@live/,");
    expect(config).toContain("webServer: undefined,");
    expect(config).toContain("  : config;");
  });

  it("keep the live spec out of every other project", () => {
    expect(config).toContain("const EXTRA_TAGS = /@forced-colors|@zoom|@delivery|@live/;");
    expect(read("e2e/live.spec.ts")).toContain('test("@live ');
  });
});

describe("the production check", () => {
  const workflow = read(".github/workflows/production-check.yml");

  it("runs every six hours and on demand, never on a push or a pull request", () => {
    expect(workflow).toMatch(/schedule:\n\s+- cron: "17 \*\/6 \* \* \*"/);
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toMatch(/^\s+(push|pull_request)/m);
  });

  it("reads the repository, holds no secret and installs exactly what it ran with", () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(workflow).not.toMatch(/secrets\./);
    expect(workflow).toContain("pnpm install --frozen-lockfile");
    expect(workflow).toContain("playwright install --with-deps chromium webkit");
  });

  it("checks the console and then every page, on the live site, even after the console fails", () => {
    expect(workflow).toContain("run: node scripts/live-console.mjs https://smarthaus.ae");
    const pages = workflow.slice(workflow.indexOf("- name: Every page, read only"));
    expect(pages).toContain("if: ${{ !cancelled() }}");
    expect(pages).toContain(
      'run: pnpm exec playwright test --project "live Desktop Chrome" --project "live iPhone 17"',
    );
    expect(pages).toMatch(/env:\n\s+E2E_LIVE: https:\/\/smarthaus\.ae\n/);
  });
});
