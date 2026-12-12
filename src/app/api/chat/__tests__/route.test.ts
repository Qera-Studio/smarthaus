/**
 * @jest-environment node
 */

// The chat box's endpoint as a visitor's browser, or a script, reaches it.
import { randomUUID } from "node:crypto";
import { HONEYPOT_FIELD } from "../../../../lib/contact-fields";
import { getSettings } from "../../../../sanity/content";
import { GET, POST } from "../route";

jest.mock("../../../../sanity/content", () => ({ getSettings: jest.fn() }));

const STAFF = "971500000001";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** Monday 12:00 in Dubai. */
const MONDAY_NOON = Date.parse("2026-12-14T08:00:00Z");
/** Monday 19:00 in Dubai, an hour after closing. */
const MONDAY_EVENING = Date.parse("2026-12-14T15:00:00Z");

let ipCounter = 0;
const freshIp = () => `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

function send(body: unknown, ip = freshIp()) {
  return POST(
    new Request("https://smarthaus.ae/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function poll(id: string | null, ip = freshIp()) {
  const query = id === null ? "" : `?id=${encodeURIComponent(id)}`;
  return GET(
    new Request(`https://smarthaus.ae/api/chat${query}`, { headers: { "x-forwarded-for": ip } }),
  );
}

const message = (text: string, extra: Record<string, unknown> = {}) => ({
  text,
  page: "/pricing",
  locale: "en",
  ...extra,
});

const env = process.env;
let now: number;
let sent: { to: string; type: string; text?: { body: string }; template?: unknown }[];
let refuse: boolean;

beforeEach(() => {
  process.env = {
    ...env,
    WHATSAPP_TOKEN: "meta-token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_APP_SECRET: "app-secret",
    CHAT_STAFF_NUMBER: STAFF,
    CHAT_ALIAS: "Sara",
  };
  for (const name of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "VERCEL", "CHAT_ALIAS_AR"]) {
    delete process.env[name];
  }
  delete (globalThis as { chatMemory?: unknown }).chatMemory;
  now = MONDAY_NOON;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  sent = [];
  refuse = false;
  jest.spyOn(global, "fetch").mockImplementation(async (url, init) => {
    expect(String(url)).toBe("https://graph.facebook.com/v24.0/123/messages");
    if (refuse) return Response.json({ error: { code: 131026 } }, { status: 400 });
    sent.push(JSON.parse(String(init?.body)));
    return Response.json({ messages: [{ id: `wamid.${sent.length}` }] });
  });
  jest.mocked(getSettings).mockResolvedValue({
    contact: {
      hours: {
        days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        opens: "09:00",
        closes: "18:00",
      },
    },
  } as never);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.mocked(getSettings).mockReset();
  process.env = env;
});

describe("while the chat is not set up", () => {
  it("answers 404 to a poll and to a message, so the box falls back to the WhatsApp link", async () => {
    delete process.env.WHATSAPP_TOKEN;
    expect((await poll(randomUUID())).status).toBe(404);
    expect((await send(message("hello"))).status).toBe(404);
    expect(sent).toHaveLength(0);
  });
});

describe("POST /api/chat", () => {
  it("starts a chat, relays the message to staff, and answers with the chat's id, never cached", async () => {
    const response = await send(message("Do you install in Arabian Ranches?"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body.id).toMatch(UUID);
    expect(body.message).toEqual({
      id: expect.stringMatching(UUID),
      from: "user",
      text: "Do you install in Arabian Ranches?",
      at: MONDAY_NOON,
      tick: "sent",
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: STAFF,
      type: "template",
      template: {
        name: "website_chat",
        components: [
          {
            parameters: [
              { text: `#${body.id.slice(0, 4).toUpperCase()} · new chat on smarthaus.ae/pricing` },
              { text: "Do you install in Arabian Ranches?" },
            ],
          },
        ],
      },
    });
    expect(getSettings).toHaveBeenCalledWith("en");
  });

  it("keeps a chat going under the id it gave out", async () => {
    const { id } = await (await send(message("First"))).json();
    const second = await (await send(message("Second", { id }))).json();
    expect(second.id).toBe(id);
    const view = await (await poll(id)).json();
    expect(view.messages.map((m: { text: string }) => m.text)).toEqual(["First", "Second"]);
  });

  it("reads the hours in the visitor's language and tells staff the chat is from the Arabic site", async () => {
    const response = await send(message("مرحبا", { page: "/", locale: "ar" }));
    expect(response.status).toBe(200);
    expect(getSettings).toHaveBeenCalledWith("ar");
    expect(JSON.stringify(sent[0])).toContain("(Arabic site)");
  });

  it("trims the visitor's text before it is stored or sent", async () => {
    const { message: stored } = await (await send(message("   Hello there \n"))).json();
    expect(stored.text).toBe("Hello there");
    expect(JSON.stringify(sent[0])).toContain('"text":"Hello there"');
  });

  it("still answers 200 when Meta refuses, with the message marked failed and the failure logged", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    refuse = true;
    const response = await send(message("hello"));
    expect(response.status).toBe(200);
    const { id, message: stored } = await response.json();
    expect(stored.tick).toBe("failed");
    expect(errors).toHaveBeenCalledWith("[chat] relay to staff failed", expect.any(Error));
    const view = await (await poll(id)).json();
    expect(view.messages[0].tick).toBe("failed");
  });

  it("answers 409 after closing time, and nothing reaches staff", async () => {
    now = MONDAY_EVENING;
    const response = await send(message("Anyone there?"));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "closed" });
    expect(sent).toHaveLength(0);
  });

  it("answers 429 full once a chat holds 60 messages, and relays no more", async () => {
    const { id } = await (await send(message("1"))).json();
    for (let i = 2; i <= 60; i += 1) {
      expect((await send(message(String(i), { id }))).status).toBe(200);
    }
    const response = await send(message("61", { id }));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "full" });
    expect(sent).toHaveLength(60);
  });

  describe("the honeypot", () => {
    it("gives a bot that fills it what a person would get, and sends and stores nothing", async () => {
      const response = await send(message("Buy cheap followers", { [HONEYPOT_FIELD]: "Acme" }));
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const body = await response.json();
      expect(body).toEqual({
        id: expect.stringMatching(UUID),
        message: {
          id: expect.stringMatching(UUID),
          from: "user",
          text: "Buy cheap followers",
          at: MONDAY_NOON,
          tick: "sent",
        },
      });
      expect(sent).toHaveLength(0);
      expect(getSettings).not.toHaveBeenCalled();
      expect((await poll(body.id)).status).toBe(404);
    });

    it("lets a person's empty honeypot through", async () => {
      expect((await send(message("hello", { [HONEYPOT_FIELD]: "" }))).status).toBe(200);
      expect(sent).toHaveLength(1);
    });
  });

  describe("bodies it refuses", () => {
    it("answers 413 to a body over 4096 characters, and sends nothing", async () => {
      const padded = JSON.stringify(message("hi", { pad: "x".repeat(4096) }));
      expect((await send(padded)).status).toBe(413);
      expect(sent).toHaveLength(0);
    });

    it("takes a body of exactly 4096 characters", async () => {
      const base = JSON.stringify(message("hi", { pad: "" }));
      const padded = JSON.stringify(message("hi", { pad: "x".repeat(4096 - base.length) }));
      expect(padded).toHaveLength(4096);
      expect((await send(padded)).status).toBe(200);
    });

    it.each([
      ["not JSON", "{not json"],
      ["empty", ""],
    ])("answers 400 to a body that is %s", async (_name, body) => {
      const response = await send(body);
      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
    });

    it.each([
      ["no text", { page: "/", locale: "en" }],
      ["text of only spaces", message("   ")],
      ["text over 800 characters", message("x".repeat(801))],
      ["a page that is not a path on the site", message("hi", { page: "https://evil.example/" })],
      ["a page over 200 characters", message("hi", { page: `/${"a".repeat(200)}` })],
      ["a language the site does not have", message("hi", { locale: "fr" })],
      ["an id that is not a string", message("hi", { id: 42 })],
      ["a honeypot that is not a string", message("hi", { [HONEYPOT_FIELD]: 1 })],
      ["JSON that is not an object", ["hi"]],
      ["null", null],
    ])("answers 400 invalid to %s, and sends nothing", async (_name, body) => {
      const response = await send(body);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "invalid" });
      expect(sent).toHaveLength(0);
    });

    it("takes the longest text and page the box allows", async () => {
      const longest = message("x".repeat(800), { page: `/${"a".repeat(199)}` });
      expect((await send(longest)).status).toBe(200);
    });
  });

  describe("rate limit", () => {
    it("answers 429 after 20 sends from one client, before reading the body", async () => {
      const ip = "198.19.1.1";
      for (let i = 0; i < 20; i += 1) expect((await send("{", ip)).status).toBe(400);
      const response = await send(message("hello"), ip);
      expect(response.status).toBe(429);
      expect(await response.json()).toEqual({ error: "rate" });
      expect(sent).toHaveLength(0);
    });

    it("keeps serving other clients while one is limited", async () => {
      const ip = "198.19.1.2";
      for (let i = 0; i <= 20; i += 1) await send("{", ip);
      expect((await send(message("hello"))).status).toBe(200);
    });
  });
});

describe("GET /api/chat", () => {
  it("shows the chat as the box draws it, never cached", async () => {
    const { id, message: stored } = await (await send(message("hello"))).json();
    const response = await poll(id);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ whatsapp: false, messages: [stored] });
  });

  it.each([
    ["no id", null],
    ["an empty id", ""],
    ["a store key", "chat:1:m"],
    ["a path", "../../etc/passwd"],
  ])("answers 400 to a poll with %s", async (_name, id) => {
    expect((await poll(id)).status).toBe(400);
  });

  it("answers 404 for a chat that does not exist or has expired", async () => {
    expect((await poll(randomUUID())).status).toBe(404);
  });

  it("answers 429 after 40 polls a minute from one client, and serves others", async () => {
    const ip = "198.19.2.1";
    const id = randomUUID();
    for (let i = 0; i < 40; i += 1) expect((await poll(id, ip)).status).toBe(404);
    expect((await poll(id, ip)).status).toBe(429);
    expect((await poll(id)).status).toBe(404);
  });
});
