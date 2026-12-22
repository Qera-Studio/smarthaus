/**
 * @jest-environment node
 */
const mockParseBody = jest.fn();
jest.mock("next-sanity/webhook", () => ({ parseBody: (...a: unknown[]) => mockParseBody(...a) }));
const mockRevalidateTag = jest.fn();
jest.mock("next/cache", () => ({ revalidateTag: (...a: unknown[]) => mockRevalidateTag(...a) }));
// The work after the answer, held until a test runs it.
const mockAfter: (() => Promise<void>)[] = [];
jest.mock("next/server", () => ({ after: (fn: () => Promise<void>) => mockAfter.push(fn) }));
const mockNotify = jest.fn();
jest.mock("../../../../lib/indexnow", () => ({
  ...jest.requireActual("../../../../lib/indexnow"),
  notifyIndexNow: (...a: unknown[]) => mockNotify(...a),
}));

import type { NextRequest } from "next/server";
import { POST } from "../route";
import { SANITY_TAG } from "../../../../sanity/env";
import { getDoc, getDocs } from "../../../../sanity/fetch";
import type { Post } from "../../../../sanity/types";
import * as seeded from "../../../../../sanity/seed";

const seed = seeded as {
  seedDoc: (id: string) => object;
  seedDocs: (type: string) => object[];
};

const request = {} as NextRequest;
const env = process.env;

beforeEach(() => {
  process.env = { ...env, SANITY_REVALIDATE_SECRET: "s".repeat(32) };
  mockParseBody.mockReset();
  mockRevalidateTag.mockReset();
  mockAfter.length = 0;
  mockNotify.mockReset();
  jest.mocked(getDoc).mockImplementation(async (id: string) => seed.seedDoc(id));
  jest.mocked(getDocs).mockImplementation(async (type: string) => seed.seedDocs(type));
});

afterAll(() => {
  process.env = env;
});

describe("the publish webhook", () => {
  it("expires every cached content fetch on a correctly signed call", async () => {
    mockParseBody.mockResolvedValue({ isValidSignature: true, body: { _type: "homePage" } });
    const response = await POST(request);
    expect(response.status).toBe(204);
    expect(mockRevalidateTag).toHaveBeenCalledWith(SANITY_TAG, { expire: 0 });
  });

  it("checks the signature against the secret, after waiting out Content Lake", async () => {
    mockParseBody.mockResolvedValue({ isValidSignature: true, body: {} });
    await POST(request);
    expect(mockParseBody).toHaveBeenCalledWith(request, "s".repeat(32), true);
  });

  it("tells IndexNow, once it has answered, of the pages in search this publish changed", async () => {
    const now = new Date().toISOString();
    jest
      .mocked(getDoc)
      .mockImplementation(async (id: string) =>
        id === "contactPage"
          ? { ...seed.seedDoc(id), updatedAt: now }
          : id === "aboutPage"
            ? { ...seed.seedDoc(id), updatedAt: "2026-11-11T08:00:00Z" }
            : seed.seedDoc(id),
      );
    mockParseBody.mockResolvedValue({ isValidSignature: true, body: {} });
    await POST(request);
    expect(mockNotify).not.toHaveBeenCalled();
    expect(mockAfter).toHaveLength(1);
    await mockAfter[0]!();
    expect(mockNotify).toHaveBeenCalledWith([
      "https://smarthaus.ae/contact",
      "https://smarthaus.ae/ar/contact",
    ]);
  });

  // An article's sitemap date is a day an editor sets, never the publish
  // itself: IndexNow reads Sanity's own edit time (row 237).
  async function notified(posts: (seeded: Post[]) => Post[]): Promise<unknown> {
    jest
      .mocked(getDocs)
      .mockImplementation(async (type: string) => posts(seed.seedDocs(type) as Post[]));
    mockParseBody.mockResolvedValue({ isValidSignature: true, body: { _type: "post" } });
    await POST(request);
    await mockAfter[0]!();
    return mockNotify.mock.calls[0]![0];
  }

  it("tells IndexNow of a new article, and of /blog that lists it, whatever day it is dated", async () => {
    const now = new Date().toISOString();
    const urls = await notified((seeded) => [
      { ...seeded[0]!, slug: "new-article", date: "2026-12-01", updatedAt: now },
      ...seeded,
    ]);
    expect(urls).toEqual([
      "https://smarthaus.ae/blog",
      "https://smarthaus.ae/ar/blog",
      "https://smarthaus.ae/blog/new-article",
      "https://smarthaus.ae/ar/blog/new-article",
    ]);
  });

  it("tells IndexNow of an edited article, though its updated date is days old", async () => {
    const now = new Date().toISOString();
    let slug = "";
    const urls = await notified(([first, ...rest]) => {
      slug = first!.slug;
      return [{ ...first!, updated: "2026-12-01", updatedAt: now }, ...rest];
    });
    expect(urls).toEqual([
      "https://smarthaus.ae/blog",
      "https://smarthaus.ae/ar/blog",
      `https://smarthaus.ae/blog/${slug}`,
      `https://smarthaus.ae/ar/blog/${slug}`,
    ]);
  });

  it.each([false, null])("changes nothing on a signature that is %p", async (valid) => {
    mockParseBody.mockResolvedValue({ isValidSignature: valid, body: {} });
    const response = await POST(request);
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
    expect(mockRevalidateTag).not.toHaveBeenCalled();
    expect(mockAfter).toHaveLength(0);
  });

  it("refuses everything when no secret is configured, rather than trusting anyone", async () => {
    delete process.env.SANITY_REVALIDATE_SECRET;
    const response = await POST(request);
    expect(response.status).toBe(503);
    expect(mockParseBody).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });
});

describe("a body that is not JSON", () => {
  it("answers 400 and changes nothing, where parseBody throws", async () => {
    mockParseBody.mockRejectedValue(
      new SyntaxError("Unexpected token 'o', \"nope\" is not valid JSON"),
    );
    expect((await POST(request)).status).toBe(400);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
    expect(mockAfter).toHaveLength(0);
  });
});
