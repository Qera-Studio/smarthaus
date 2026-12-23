/**
 * @jest-environment node
 */
import { GET, buildFeed } from "../[lang]/feed.xml/route";

// The feed's route, in Node for its Response; what the feed says is feed.test.ts's (row 237).

describe("/feed.xml", () => {
  it("answers as RSS in each language, and not for a language the site has not", async () => {
    // The request is not read: the language is the address's.
    const request = new Request("https://smarthaus.ae/feed.xml");
    const en = await GET(request, {
      params: Promise.resolve({ lang: "en" }),
    });
    expect(en.headers.get("content-type")).toBe("application/rss+xml; charset=utf-8");
    expect(await en.text()).toBe(await buildFeed("en"));
    const fr = await GET(request, {
      params: Promise.resolve({ lang: "fr" }),
    });
    expect(fr.status).toBe(404);
  });
});
