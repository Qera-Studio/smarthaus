/**
 * @jest-environment node
 */
// The Studio's own routes, answered from the assets (checklist 264): a deep link
// or a reload under /studio gets the Studio's page; everything else goes on to
// OpenNext as it did.
import { isStudioRoute, STUDIO_PAGE, withStudio } from "../studio-assets";

const ctx = { waitUntil: () => {} };

function setup() {
  const page = new Response('<div id="sanity"></div>', {
    headers: { "content-type": "text/html" },
  });
  const assets = jest.fn<Promise<Response>, [Request]>(async () => page);
  const next = jest.fn<Promise<Response>, [Request]>(async () => new Response("next"));
  const worker = withStudio({ fetch: next });
  const env = { ASSETS: { fetch: assets } };
  const fetch = (url: string, init?: RequestInit) =>
    worker.fetch(new Request(`https://smarthaus.ae${url}`, init), env, ctx);
  return { assets, next, page, fetch };
}

describe("isStudioRoute", () => {
  it.each(["/studio/structure", "/studio/structure/blog;drafts.article", "/studio/presentation"])(
    "%s is the Studio's",
    (path) => expect(isStudioRoute(path)).toBe(true),
  );

  it.each([
    "/",
    "/studio",
    "/studios",
    "/studio-x/a",
    "/en/studio/x",
    "/studio/static/sanity-x.js",
  ])("%s is not", (path) => expect(isStudioRoute(path)).toBe(false));
});

describe("withStudio", () => {
  it("answers a deep link with the Studio's page from the assets", async () => {
    const { assets, next, page, fetch } = setup();
    const response = await fetch("/studio/structure/blog");
    expect(response).toBe(page);
    expect(next).not.toHaveBeenCalled();
    expect(assets).toHaveBeenCalledTimes(1);
    expect(new URL(assets.mock.calls[0]![0].url).pathname).toBe(STUDIO_PAGE);
  });

  it("asks for the page on the same host, with the visitor's headers, so a 304 still works", async () => {
    const { assets, fetch } = setup();
    await fetch("/studio/presentation?preview=%2F", { headers: { "if-none-match": '"abc"' } });
    const asked = assets.mock.calls[0]![0];
    expect(asked.url).toBe("https://smarthaus.ae/studio/");
    expect(asked.headers.get("if-none-match")).toBe('"abc"');
  });

  it("answers HEAD the same way, and keeps the method", async () => {
    const { assets, next, fetch } = setup();
    await fetch("/studio/structure", { method: "HEAD" });
    expect(next).not.toHaveBeenCalled();
    expect(assets.mock.calls[0]![0].method).toBe("HEAD");
  });

  it("sends anything but a read on to OpenNext", async () => {
    const { assets, next, fetch } = setup();
    const response = await fetch("/studio/structure", { method: "POST", body: "x" });
    expect(await response.text()).toBe("next");
    expect(assets).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("sends a missing Studio file on to OpenNext, which answers 404, never the page", async () => {
    const { assets, next, fetch } = setup();
    await fetch("/studio/static/sanity-old.js");
    expect(assets).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("leaves every other address to OpenNext, untouched", async () => {
    const { assets, next, fetch } = setup();
    await fetch("/contact?x=1");
    expect(assets).not.toHaveBeenCalled();
    expect(next.mock.calls[0]![0].url).toBe("https://smarthaus.ae/contact?x=1");
  });

  it("keeps the rest of the handler it wraps", () => {
    const scheduled = jest.fn();
    const worker = withStudio({
      fetch: async () => new Response(""),
      scheduled,
    } as never) as never as {
      scheduled: unknown;
    };
    expect(worker.scheduled).toBe(scheduled);
  });
});
