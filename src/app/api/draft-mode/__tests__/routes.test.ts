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
/** The cookies the response will set, by name: the last set of each wins, as in Next. */
const mockJar = new Map<string, { name: string; value: string }>();
jest.mock("next/headers", () => ({
  draftMode: async () => ({ disable: mockDisable }),
  cookies: async () => ({ set: (c: { name: string; value: string }) => mockJar.set(c.name, c) }),
}));

import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import {
  CLEARED_STAMP,
  STAMP_ATTRIBUTES,
  STAMP_COOKIE,
  stampValid,
} from "../../../../sanity/draft";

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

describe("the stamp that comes with entering", () => {
  const call = (ip: string) =>
    new Request("https://smarthaus.ae/api/draft-mode/enable", {
      headers: { "x-forwarded-for": ip },
    });
  const enable = () => mockDefine.mock.results[0]!.value.GET as jest.Mock;
  const stamp = () => mockJar.get(STAMP_COOKIE);

  beforeEach(() => {
    process.env.SANITY_REVALIDATE_SECRET = "webhook-secret-of-at-least-thirty-two-characters";
    mockJar.clear();
  });
  afterAll(() => {
    delete process.env.SANITY_REVALIDATE_SECRET;
  });

  it("is kept, fresh and signed, when next-sanity ends a good entry with its redirect", async () => {
    const { GET } = await import("../enable/route");
    enable().mockImplementationOnce(() => redirect("/about"));
    await expect(GET(call("198.18.30.1"))).rejects.toThrow("NEXT_REDIRECT");
    expect(stampValid(stamp()!.value)).toBe(true);
    expect(stamp()).toEqual({ name: STAMP_COOKIE, value: stamp()!.value, ...STAMP_ATTRIBUTES });
  });

  it("is kept when next-sanity answers with a page of its own, the frame's cookie check", async () => {
    const { GET } = await import("../enable/route");
    enable().mockResolvedValueOnce(new Response("check", { status: 200 }));
    expect((await GET(call("198.18.30.2"))).status).toBe(200);
    expect(stampValid(stamp()!.value)).toBe(true);
  });

  it("is taken back off when the Studio's secret does not check out", async () => {
    const { GET } = await import("../enable/route");
    enable().mockResolvedValueOnce(new Response("Invalid secret", { status: 401 }));
    expect((await GET(call("198.18.30.3"))).status).toBe(401);
    expect(stamp()).toEqual(CLEARED_STAMP);
  });

  it("is taken back off when the check itself fails, and the failure still surfaces", async () => {
    const { GET } = await import("../enable/route");
    enable().mockRejectedValueOnce(new Error("Content Lake unreachable"));
    await expect(GET(call("198.18.30.4"))).rejects.toThrow("Content Lake unreachable");
    expect(stamp()).toEqual(CLEARED_STAMP);
  });

  it("is never issued without the secret, so the preview stays closed", async () => {
    delete process.env.SANITY_REVALIDATE_SECRET;
    const { GET } = await import("../enable/route");
    enable().mockResolvedValueOnce(new Response(null, { status: 307 }));
    await GET(call("198.18.30.5"));
    expect(stamp()).toBeUndefined();
  });
});

describe("leaving draft mode", () => {
  it("clears the draft cookie and its stamp and goes back to the home page", async () => {
    const { GET } = await import("../disable/route");
    mockJar.clear();
    const response = await GET(new NextRequest("https://smarthaus.ae/api/draft-mode/disable"));
    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(mockJar.get(STAMP_COOKIE)).toEqual(CLEARED_STAMP);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://smarthaus.ae/");
  });
});
