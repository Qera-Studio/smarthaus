/**
 * @jest-environment node
 */
const mockDefine = jest.fn((options: unknown) => {
  void options;
  return { GET: jest.fn() };
});
jest.mock("next-sanity/draft-mode", () => ({
  defineEnableDraftMode: (o: unknown) => mockDefine(o),
}));

const mockWithConfig = jest.fn((config: unknown) => ({ config }));
const mockCreateClient = jest.fn((config: unknown) => {
  void config;
  return { withConfig: mockWithConfig };
});
jest.mock("next-sanity", () => ({ createClient: (c: unknown) => mockCreateClient(c) }));

const mockDisable = jest.fn();
jest.mock("next/headers", () => ({ draftMode: async () => ({ disable: mockDisable }) }));

import { NextRequest } from "next/server";

describe("entering draft mode", () => {
  beforeAll(() => {
    process.env.SANITY_API_TOKEN = "viewer-token";
  });

  it("is next-sanity's route, checking the Studio's secret with the Viewer token", async () => {
    const route = await import("../enable/route");
    expect(mockDefine).toHaveBeenCalledTimes(1);
    expect(mockWithConfig).toHaveBeenCalledWith({ token: "viewer-token" });
    expect(mockDefine.mock.calls[0]![0]).toEqual({ client: { config: { token: "viewer-token" } } });
    expect(typeof route.GET).toBe("function");
  });

  it("reads the published dataset without a token everywhere else", () => {
    expect(mockCreateClient).toHaveBeenCalledWith(
      expect.objectContaining({ useCdn: false, perspective: "published" }),
    );
    expect(mockCreateClient.mock.calls[0]![0]).not.toHaveProperty("token");
  });
});

describe("a ceiling per address on entering", () => {
  const at = (ip: string) =>
    new Request("https://smarthaus.ae/api/draft-mode/enable", {
      headers: { "x-forwarded-for": ip },
    });
  const enable = () => mockDefine.mock.results[0]!.value.GET as jest.Mock;

  it("hands each call to next-sanity and returns its answer", async () => {
    const { GET } = await import("../enable/route");
    const answer = new Response(null, { status: 307 });
    enable().mockResolvedValueOnce(answer);
    const call = at("198.18.20.1");
    expect(await GET(call)).toBe(answer);
    expect(enable()).toHaveBeenCalledWith(call);
  });

  it("answers 429 after 30 calls a minute from one address, before asking Sanity, and serves others", async () => {
    const { GET } = await import("../enable/route");
    enable().mockResolvedValue(new Response(null, { status: 401 }));
    for (let i = 0; i < 30; i += 1) expect((await GET(at("198.18.20.2"))).status).toBe(401);
    enable().mockClear();
    expect((await GET(at("198.18.20.2"))).status).toBe(429);
    expect(enable()).not.toHaveBeenCalled();
    expect((await GET(at("198.18.20.3"))).status).toBe(401);
  });
});

describe("leaving draft mode", () => {
  it("clears the draft cookie and goes back to the home page", async () => {
    const { GET } = await import("../disable/route");
    const response = await GET(new NextRequest("https://smarthaus.ae/api/draft-mode/disable"));
    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://smarthaus.ae/");
  });
});
