/**
 * @jest-environment node
 */

// The Worker's assets binding answers before headers() in next.config.ts can, so
// public/_headers must give its files the same headers (checklist 84): without it chunks,
// fonts and pictures went out with no nosniff, HSTS or CORP. These tests hold the two together.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import nextConfig from "../../next.config";
import { IMMUTABLE, PUBLIC_ASSET } from "../lib/image-cache";

const FILE = readFileSync(join(__dirname, "../../public/_headers"), "utf8");

/** Cloudflare's format: a path at the line's start, its headers indented under it. */
function parse(text: string): Map<string, Map<string, string>> {
  const rules = new Map<string, Map<string, string>>();
  let current: Map<string, string> | undefined;
  for (const line of text.split("\n")) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      rules.set(line.trim(), current);
      continue;
    }
    const colon = line.indexOf(":");
    current!.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
  }
  return rules;
}

const rules = parse(FILE);

/** next.config.ts's headers for a source, with PLAYWRIGHT unset as on a deploy. */
async function configHeaders(source: string): Promise<Map<string, string>> {
  const saved = process.env["PLAYWRIGHT"];
  delete process.env["PLAYWRIGHT"];
  try {
    const rule = (await nextConfig.headers!()).find((each) => each.source === source && !each.has);
    expect(rule).toBeDefined();
    return new Map(rule!.headers.map((header) => [header.key.toLowerCase(), header.value]));
  } finally {
    if (saved !== undefined) process.env["PLAYWRIGHT"] = saved;
  }
}

describe("public/_headers", () => {
  it("has exactly the rules the Worker's files need", () => {
    expect([...rules.keys()]).toEqual([
      "/*",
      "/_next/static/*",
      "/fonts/*",
      "/hero/*",
      "/brand/*",
      "/icons/*",
      "/studio/*",
    ]);
  });

  it.each([
    "strict-transport-security",
    "x-content-type-options",
    "x-frame-options",
    "cross-origin-resource-policy",
    "referrer-policy",
  ])("gives every file next.config.ts's %s", async (key) => {
    const site = await configHeaders("/(.*)");
    expect(rules.get("/*")!.get(key)).toBe(site.get(key));
    expect(site.get(key)).toBeTruthy();
  });

  it("sends the deploy's HSTS, never the test server's max-age=0", () => {
    expect(rules.get("/*")!.get("strict-transport-security")).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
  });

  it("puts no Cache-Control on every file, since Cloudflare joins the rules that match", () => {
    expect(rules.get("/*")!.has("cache-control")).toBe(false);
  });

  it("keeps Next's fingerprinted files a year, immutable", () => {
    expect(rules.get("/_next/static/*")!.get("cache-control")).toBe(IMMUTABLE);
    expect([...rules.get("/_next/static/*")!.keys()]).toEqual(["cache-control"]);
  });

  it("keeps the faces a year, immutable, as next.config.ts does: their names carry their hash", async () => {
    const config = await configHeaders("/fonts/:path*");
    expect(rules.get("/fonts/*")!.get("cache-control")).toBe(IMMUTABLE);
    expect(config.get("cache-control")).toBe(IMMUTABLE);
    expect([...rules.get("/fonts/*")!.keys()]).toEqual(["cache-control"]);
  });

  it.each(["hero", "brand", "icons"])("gives /%s next.config.ts's one-day rule", async (folder) => {
    const config = await configHeaders(`/${folder}/:path*`);
    expect(rules.get(`/${folder}/*`)!.get("cache-control")).toBe(config.get("cache-control"));
    expect([...rules.get(`/${folder}/*`)!.keys()]).toEqual(["cache-control"]);
  });

  it("matches the rule /_next/image gives a public/ picture", async () => {
    const config = await configHeaders("/hero/:path*");
    expect(config.get("cache-control")).toBe(PUBLIC_ASSET);
  });

  it("covers every folder next.config.ts gives the one-day rule", async () => {
    const folders = (await nextConfig.headers!())
      .filter((rule) => rule.headers.some((header) => header.value === PUBLIC_ASSET))
      .map((rule) => rule.source.replace(":path*", "*"));
    expect(folders.every((source) => rules.has(source))).toBe(true);
    expect(folders).toHaveLength(3);
  });

  it("names no policy a file does not need: the pages' CSP stays the Worker's, and the Studio's is its own", () => {
    for (const [path, headers] of rules) {
      if (path === "/studio/*") continue;
      expect(headers.has("content-security-policy")).toBe(false);
      expect(headers.has("permissions-policy")).toBe(false);
    }
  });

  it("keeps every line within Cloudflare's 2,000 characters", () => {
    for (const line of FILE.split("\n")) expect(line.length).toBeLessThanOrEqual(2000);
  });

  it("reads its comment lines as comments", () => {
    expect(FILE.split("\n").filter((line) => line.startsWith("#")).length).toBeGreaterThan(0);
    expect([...rules.keys()].some((key) => key.startsWith("#"))).toBe(false);
  });
});

// The Studio is static files since checklist 264, served by the assets, so
// next.config.ts's headers reach it only under `next start`; on the Worker they
// come from here, for its files, /studio/ and the page a deep link gets.
describe("the static Studio's headers", () => {
  /** What Next sends at /studio: the site-wide rule, then the Studio's on top. */
  async function nextAtStudio(): Promise<Map<string, string>> {
    return new Map([...(await configHeaders("/(.*)")), ...(await configHeaders("/studio/:path*"))]);
  }

  /** What the assets send under /studio: every matching rule, one value joined per name, as Cloudflare does. */
  function assetsAtStudio(): Map<string, string> {
    const sent = new Map<string, string>();
    for (const path of ["/*", "/studio/*"]) {
      for (const [key, value] of rules.get(path)!) {
        sent.set(key, sent.has(key) ? `${sent.get(key)}, ${value}` : value);
      }
    }
    return sent;
  }

  it("sends every header next.config.ts sends at /studio, value for value, and no other", async () => {
    const want = Object.fromEntries([...(await nextAtStudio())].sort());
    const sent = Object.fromEntries([...assetsAtStudio()].sort());
    expect(sent).toEqual(want);
  });

  it.each([
    "content-security-policy",
    "strict-transport-security",
    "x-frame-options",
    "referrer-policy",
    "permissions-policy",
    "x-content-type-options",
    "cross-origin-opener-policy",
    "cross-origin-resource-policy",
    "reporting-endpoints",
    "x-robots-tag",
  ])("sends %s", (key) => {
    expect(assetsAtStudio().get(key)).toBeTruthy();
  });

  it("names no header /* already sets, which Cloudflare would join with a comma", () => {
    const site = [...rules.get("/*")!.keys()];
    expect([...rules.get("/studio/*")!.keys()].filter((key) => site.includes(key))).toEqual([]);
  });

  it("gives the Studio its own policy: Sanity's origins in, no analytics, framed by nobody", () => {
    const policy = rules.get("/studio/*")!.get("content-security-policy")!;
    expect(policy).toContain(
      "connect-src 'self' https://*.sanity.io wss://*.sanity.io https://sanity-cdn.com;",
    );
    expect(policy).toContain("script-src 'self' 'unsafe-inline';");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toMatch(/clarity|googletagmanager|google-analytics/);
  });

  it("keeps the Studio out of search", () => {
    expect(rules.get("/studio/*")!.get("x-robots-tag")).toBe("noindex");
  });
});

describe("the Sanity pictures /_next/image may resize", () => {
  async function pattern() {
    const patterns = nextConfig.images!.remotePatterns!;
    expect(patterns).toHaveLength(1);
    return patterns[0] as { hostname: string; pathname: string; search?: string };
  }

  it("takes no query string, so no one can make new transformations of one picture", async () => {
    expect((await pattern()).search).toBe("");
  });

  it("takes only this project's pictures, from the dataset the build reads", async () => {
    const { hostname, pathname } = await pattern();
    expect(hostname).toBe("cdn.sanity.io");
    const project = process.env["NEXT_PUBLIC_SANITY_PROJECT_ID"] ?? "nqc5m5ls";
    const dataset = process.env["NEXT_PUBLIC_SANITY_DATASET"] ?? "production";
    expect(pathname).toBe(`/images/${project}/${dataset}/**`);
  });

  it("allows only the widths it lists and Next's one quality", () => {
    expect(nextConfig.images!.deviceSizes).toEqual([640, 750, 828, 1080, 1200, 1920, 2048]);
    expect(nextConfig.images!.qualities).toBeUndefined();
  });
});
