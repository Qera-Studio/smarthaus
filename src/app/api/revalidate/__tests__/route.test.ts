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
const mockSitemap = jest.fn();
jest.mock("../../../sitemap", () => ({ __esModule: true, default: () => mockSitemap() }));
const mockNotify = jest.fn();
jest.mock("../../../../lib/indexnow", () => ({
  ...jest.requireActual("../../../../lib/indexnow"),
  notifyIndexNow: (...a: unknown[]) => mockNotify(...a),
}));

import type { NextRequest } from "next/server";
import { POST } from "../route";
import { SANITY_TAG } from "../../../../sanity/env";

const request = {} as NextRequest;
const env = process.env;

beforeEach(() => {
  process.env = { ...env, SANITY_REVALIDATE_SECRET: "s".repeat(32) };
  mockParseBody.mockReset();
  mockRevalidateTag.mockReset();
  mockAfter.length = 0;
  mockSitemap.mockReset();
  mockNotify.mockReset();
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
    const now = Date.now();
    mockParseBody.mockResolvedValue({ isValidSignature: true, body: {} });
    mockSitemap.mockResolvedValue([
      { url: "https://smarthaus.ae/faq", lastModified: new Date(now).toISOString() },
      { url: "https://smarthaus.ae/about", lastModified: "2026-11-11T08:00:00Z" },
      { url: "https://smarthaus.ae/terms" },
    ]);
    await POST(request);
    expect(mockNotify).not.toHaveBeenCalled();
    expect(mockAfter).toHaveLength(1);
    await mockAfter[0]!();
    expect(mockNotify).toHaveBeenCalledWith(["https://smarthaus.ae/faq"]);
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
