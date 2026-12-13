/**
 * @jest-environment node
 */

/**
 * og:image must resolve to a host that actually serves it. The origin is
 * NEXT_PUBLIC_SITE_URL when a build sets one, else smarthaus.ae. Until 2.1.0
 * it also followed Vercel's deployment variables, so previews and the
 * vercel.app address pointed at themselves; the site now runs on Cloudflare,
 * with no previews at hosts of their own, and those variables mean nothing.
 *
 * These assert the resolution order rather than the markup.
 */

const ORIGINAL = process.env;

/** Re-imports layout.tsx under a fresh env, returning the resolved base. */
async function resolveBase(env: Record<string, string>): Promise<string> {
  jest.resetModules();
  process.env = { ...ORIGINAL, ...env };
  // Deleting is required: spreading ORIGINAL carries over whatever the real
  // shell had set, which would mask the case under test.
  if (!("NEXT_PUBLIC_SITE_URL" in env)) delete process.env.NEXT_PUBLIC_SITE_URL;
  const { generateMetadata } = (await import("../[lang]/layout")) as unknown as {
    generateMetadata: (props: {
      params: Promise<{ lang: string }>;
    }) => Promise<{ metadataBase: URL }>;
  };
  return (await generateMetadata({ params: Promise.resolve({ lang: "en" }) })).metadataBase.origin;
}

afterEach(() => {
  process.env = ORIGINAL;
});

describe("metadataBase", () => {
  it("is the canonical domain when no site URL is set", async () => {
    expect(await resolveBase({})).toBe("https://smarthaus.ae");
  });

  it("is the site URL a build sets", async () => {
    expect(await resolveBase({ NEXT_PUBLIC_SITE_URL: "https://staging.example.com" })).toBe(
      "https://staging.example.com",
    );
  });

  it("treats an empty site URL as none", async () => {
    expect(await resolveBase({ NEXT_PUBLIC_SITE_URL: "" })).toBe("https://smarthaus.ae");
  });

  it("no longer follows Vercel's deployment variables", async () => {
    const base = await resolveBase({
      VERCEL_ENV: "preview",
      VERCEL_URL: "smarthaus-git-branch.vercel.app",
      VERCEL_PROJECT_PRODUCTION_URL: "smarthaus-livid.vercel.app",
    });
    expect(base).toBe("https://smarthaus.ae");
  });
});
