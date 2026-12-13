/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  changedSince,
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY,
  notifyIndexNow,
  RECENT_MS,
} from "../indexnow";

const env = process.env;
const fetchMock = jest.fn();

beforeEach(() => {
  process.env = { ...env, DEPLOY_ENV: "production" };
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterAll(() => {
  process.env = env;
});

describe("the key", () => {
  it("is served from public/ at /<key>.txt, holding exactly itself", () => {
    const file = readFileSync(join(__dirname, "../../../public", `${INDEXNOW_KEY}.txt`), "utf8");
    expect(file).toBe(INDEXNOW_KEY);
  });

  it("is the 8 to 128 letters, digits and dashes IndexNow accepts", () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-zA-Z0-9-]{8,128}$/);
  });
});

describe("changedSince", () => {
  const since = Date.parse("2026-12-04T10:00:00Z");

  it("keeps the entries edited at or after the time, as Dates or strings", () => {
    expect(
      changedSince(
        [
          { url: "https://smarthaus.ae/a", lastModified: "2026-12-04T10:00:00Z" },
          { url: "https://smarthaus.ae/b", lastModified: new Date("2026-12-04T10:03:00Z") },
          { url: "https://smarthaus.ae/c", lastModified: "2026-12-04T09:59:59Z" },
        ],
        since,
      ),
    ).toEqual(["https://smarthaus.ae/a", "https://smarthaus.ae/b"]);
  });

  it("leaves an entry with no date to the crawl", () => {
    expect(changedSince([{ url: "https://smarthaus.ae/a" }], since)).toEqual([]);
  });

  it("looks back a few minutes, past Content Lake's wait", () => {
    expect(RECENT_MS).toBe(300_000);
  });
});

describe("notifyIndexNow", () => {
  const urls = ["https://smarthaus.ae/faq"];

  it("posts the addresses with the key and where it is kept", async () => {
    await notifyIndexNow(urls);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe(INDEXNOW_ENDPOINT);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      host: "smarthaus.ae",
      key: INDEXNOW_KEY,
      keyLocation: `https://smarthaus.ae/${INDEXNOW_KEY}.txt`,
      urlList: urls,
    });
  });

  it("sends nothing outside production", async () => {
    process.env.DEPLOY_ENV = "preview";
    await notifyIndexNow(urls);
    delete process.env.DEPLOY_ENV;
    // Vercel's own signal no longer counts (2.1.0 runs on Cloudflare).
    process.env.VERCEL_ENV = "production";
    await notifyIndexNow(urls);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends nothing when nothing changed", async () => {
    await notifyIndexNow([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("logs a refusal, and does not throw", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockResolvedValue({ ok: false, status: 422 });
    await expect(notifyIndexNow(urls)).resolves.toBeUndefined();
    expect(JSON.parse(warn.mock.calls[0]![0] as string)).toEqual({
      event: "indexnow",
      status: 422,
      urls: 1,
    });
    warn.mockRestore();
  });

  it("logs a network failure, and does not throw", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockRejectedValue(new Error("offline"));
    await expect(notifyIndexNow(urls)).resolves.toBeUndefined();
    expect(JSON.parse(warn.mock.calls[0]![0] as string)).toEqual({
      event: "indexnow",
      error: "Error: offline",
    });
    warn.mockRestore();
  });
});
