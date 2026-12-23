/**
 * @jest-environment node
 */
import { createHmac } from "node:crypto";

const mockDraftMode = jest.fn();
const mockCookies = jest.fn();
jest.mock("next/headers", () => ({
  draftMode: () => mockDraftMode(),
  cookies: () => mockCookies(),
}));

import {
  CLEARED_STAMP,
  inDraftMode,
  signStamp,
  STAMP_ATTRIBUTES,
  STAMP_COOKIE,
  STAMP_TTL_MS,
  stampValid,
} from "../draft";

const SECRET = "webhook-secret-of-at-least-thirty-two-characters";
const NOW = 1_800_000_000_000;

/** A request whose draft cookie Next did or did not accept, carrying this stamp. */
function request(bypass: boolean, stamp?: string | null) {
  mockDraftMode.mockResolvedValue({ isEnabled: bypass });
  mockCookies.mockResolvedValue({
    get: (name: string) => (name === STAMP_COOKIE && stamp ? { value: stamp } : undefined),
  });
}

beforeEach(() => {
  process.env.SANITY_REVALIDATE_SECRET = SECRET;
  jest.useFakeTimers({ now: NOW });
  mockDraftMode.mockReset();
  mockCookies.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
  delete process.env.SANITY_REVALIDATE_SECRET;
});

describe("inDraftMode", () => {
  it("is on with Next's draft cookie and a stamp signed just now", async () => {
    request(true, signStamp());
    expect(await inDraftMode()).toBe(true);
  });

  it("is still on a moment before the stamp's eight hours run out", async () => {
    request(true, signStamp(NOW - STAMP_TTL_MS + 1));
    expect(await inDraftMode()).toBe(true);
  });

  it("is off once the stamp is eight hours old: a copied cookie stops showing drafts", async () => {
    request(true, signStamp(NOW - STAMP_TTL_MS));
    expect(await inDraftMode()).toBe(false);
  });

  it("is off for a stamp whose signature was changed", async () => {
    const stamp = signStamp()!;
    const last = stamp.at(-1) === "0" ? "1" : "0";
    request(true, stamp.slice(0, -1) + last);
    expect(await inDraftMode()).toBe(false);
  });

  it("is off for a stamp with a fresh time under an old signature", async () => {
    const [, signature] = signStamp(NOW - STAMP_TTL_MS)!.split(".");
    request(true, `${NOW}.${signature}`);
    expect(await inDraftMode()).toBe(false);
  });

  it("is off for a stamp signed with the webhook's secret itself, not the key drawn from it", async () => {
    const raw = createHmac("sha256", SECRET).update(String(NOW)).digest("hex");
    request(true, `${NOW}.${raw}`);
    expect(await inDraftMode()).toBe(false);
  });

  it("is off with Next's draft cookie and no stamp", async () => {
    request(true, undefined);
    expect(await inDraftMode()).toBe(false);
  });

  it("is off with a stamp and no draft cookie, without reading the cookies at all", async () => {
    request(false, signStamp());
    expect(await inDraftMode()).toBe(false);
    // Reading them would render every published page per request.
    expect(mockCookies).not.toHaveBeenCalled();
  });

  it("is off when the secret is not set, since no stamp can be checked", async () => {
    request(true, signStamp());
    delete process.env.SANITY_REVALIDATE_SECRET;
    expect(await inDraftMode()).toBe(false);
  });

  it("is off, not an error, outside a request: a build script or a test", async () => {
    mockDraftMode.mockImplementation(() => {
      throw new Error("`draftMode` was called outside a request scope");
    });
    expect(await inDraftMode()).toBe(false);
  });
});

describe("the stamp", () => {
  it("is the time it was entered and a signature over it", () => {
    expect(signStamp()).toMatch(new RegExp(`^${NOW}\\.[0-9a-f]{64}$`));
  });

  it("is not issued without the secret", () => {
    delete process.env.SANITY_REVALIDATE_SECRET;
    expect(signStamp()).toBeNull();
  });

  it.each(["", "abc", `${NOW}.`, `.${"0".repeat(64)}`, `${NOW}.${"g".repeat(64)}`, `${NOW}.00`])(
    "refuses %p without throwing",
    (value) => {
      expect(stampValid(value)).toBe(false);
    },
  );

  it("is set and cleared with Next's own draft cookie's attributes", () => {
    expect(STAMP_ATTRIBUTES).toEqual({ httpOnly: true, secure: true, sameSite: "none", path: "/" });
    expect(CLEARED_STAMP).toEqual({
      name: STAMP_COOKIE,
      value: "",
      ...STAMP_ATTRIBUTES,
      expires: new Date(0),
    });
  });

  it("is lax and not secure in development, as Next's own is, so a preview works over http", () => {
    const env = process.env as Record<string, string | undefined>;
    const was = env.NODE_ENV;
    env.NODE_ENV = "development";
    try {
      jest.isolateModules(() => {
        const { STAMP_ATTRIBUTES: dev } = jest.requireActual<typeof import("../draft")>("../draft");
        expect(dev).toEqual({ httpOnly: true, secure: false, sameSite: "lax", path: "/" });
      });
    } finally {
      env.NODE_ENV = was;
    }
  });
});
