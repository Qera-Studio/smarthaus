/**
 * @jest-environment node
 */

// "Want the reply after you close this page?" as a visitor's browser, or a script, reaches it.
import { randomUUID } from "node:crypto";
import { chatFromEnv, post } from "../../../../../lib/chat";
import { GET } from "../../route";
import { POST } from "../route";

const STAFF = "971500000001";
const VISITOR = "971543755150";

let ipCounter = 0;
const freshIp = () => `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

function handOff(
  body: unknown,
  ip = freshIp(),
  headers: Record<string, string> = {},
  handler: typeof POST = POST,
) {
  return handler(
    new Request("https://smarthaus.ae/api/chat/handoff", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

/** The route as another server instance loads it: its own limiters, the same store. */
async function anotherInstance(): Promise<typeof POST> {
  let handler: typeof POST | undefined;
  await jest.isolateModulesAsync(async () => {
    ({ POST: handler } = await import("../route"));
  });
  return handler!;
}

/** A chat in progress, as the box would have started it. */
async function startChat(locale: "en" | "ar" = "en") {
  const result = await post(chatFromEnv()!, { text: "hello", page: "/", locale });
  if (!result.ok) throw new Error("expected the chat to start");
  sent.length = 0;
  return result.id;
}

const env = process.env;
let sent: { to: string; type: string; template?: { name: string; language: { code: string } } }[];
let refuse: boolean;

beforeEach(() => {
  process.env = {
    ...env,
    WHATSAPP_TOKEN: "meta-token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_APP_SECRET: "app-secret",
    CHAT_STAFF_NUMBER: STAFF,
    CHAT_ALIAS: "Sara",
    CHAT_ALIAS_AR: "سارة",
    // The forms' email settings, which replies by email go out with.
    RESEND_API_KEY: "re_test",
    LEAD_FROM_EMAIL: "hello@send.smarthaus.ae",
  };
  for (const name of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "DEPLOY_ENV"])
    delete process.env[name];
  delete (globalThis as { chatMemory?: unknown }).chatMemory;
  sent = [];
  refuse = false;
  jest.spyOn(global, "fetch").mockImplementation(async (url, init) => {
    expect(String(url)).toBe("https://graph.facebook.com/v24.0/123/messages");
    const body = JSON.parse(String(init?.body));
    if (refuse && body.to !== STAFF) {
      return Response.json({ error: { code: 131026 } }, { status: 400 });
    }
    sent.push(body);
    return Response.json({ messages: [{ id: `wamid.${sent.length}` }] });
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  process.env = env;
});

describe("POST /api/chat/handoff", () => {
  it("answers 404 while the chat is not set up", async () => {
    delete process.env.CHAT_STAFF_NUMBER;
    expect((await handOff({ id: randomUUID(), phone: "054 375 5150" })).status).toBe(404);
    expect(sent).toHaveLength(0);
  });

  it("writes to the visitor's WhatsApp first, as the alias, and tells staff", async () => {
    const id = await startChat();
    const response = await handOff({ id, phone: "054 375 5150" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(sent[0]).toMatchObject({
      to: VISITOR,
      type: "template",
      template: {
        name: "chat_handoff",
        language: { code: "en" },
        components: [{ parameters: [{ text: "Sara" }] }],
      },
    });
    expect(sent[1]).toMatchObject({ to: STAFF });
    expect(JSON.stringify(sent[1])).toContain(`asked to carry on in WhatsApp, +${VISITOR}`);
  });

  it("shows the box that the chat now goes on in WhatsApp", async () => {
    const id = await startChat();
    await handOff({ id, phone: "054 375 5150" });
    const view = await (
      await GET(
        new Request("https://smarthaus.ae/api/chat", {
          headers: { "x-forwarded-for": freshIp(), "x-chat-id": id },
        }),
      )
    ).json();
    expect(view.whatsapp).toBe(true);
    expect(view.messages.at(-1)).toMatchObject({ from: "note", text: "handoff" });
  });

  it("writes in Arabic, with the Arabic alias, to a visitor from the Arabic site", async () => {
    const id = await startChat("ar");
    expect((await handOff({ id, phone: "054 375 5150" })).status).toBe(200);
    expect(sent[0]).toMatchObject({
      template: { language: { code: "ar" }, components: [{ parameters: [{ text: "سارة" }] }] },
    });
  });

  it.each([
    ["the local form", "054 375 5150"],
    ["the international form", "+971 54 375 5150"],
    ["the international form with 00", "00971 54 375 5150"],
    ["the number without the trunk zero", "54 375 5150"],
    ["dashes and brackets", "(054) 375-5150"],
  ])("takes a UAE mobile written in %s", async (_name, phone) => {
    const id = await startChat();
    expect((await handOff({ id, phone })).status).toBe(200);
    expect(sent[0]?.to).toBe(VISITOR);
  });

  it("writes to the visitor only once per chat, however often they ask", async () => {
    const id = await startChat();
    expect((await handOff({ id, phone: "054 375 5150" })).status).toBe(200);
    expect((await handOff({ id, phone: "050 123 4567" })).status).toBe(200);
    expect(sent.filter((m) => m.to !== STAFF).map((m) => m.to)).toEqual([VISITOR]);
  });

  it("answers 404 for a chat that does not exist or has expired, and writes to nobody", async () => {
    const response = await handOff({ id: randomUUID(), phone: "054 375 5150" });
    expect(response.status).toBe(404);
    expect(sent).toHaveLength(0);
  });

  it("answers 502 failed when Meta refuses to write to the number, and logs it", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const id = await startChat();
    refuse = true;
    const response = await handOff({ id, phone: "054 375 5150" });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "failed" });
    expect(errors).toHaveBeenCalledWith("[chat] hand-off failed", expect.any(Error));
  });

  describe("by email", () => {
    const view = async (id: string) =>
      (
        await GET(
          new Request("https://smarthaus.ae/api/chat", {
            headers: { "x-forwarded-for": freshIp(), "x-chat-id": id },
          }),
        )
      ).json();

    it("takes the address, writes to nobody, and shows the box the reply will come by email", async () => {
      const id = await startChat();
      const response = await handOff({ id, email: "amal@example.com" });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true });
      expect(sent).toHaveLength(0);
      const shown = await view(id);
      expect(shown.email).toBe(true);
      expect(shown.messages.at(-1)).toMatchObject({ from: "note", text: "email" });
      expect(JSON.stringify(shown)).not.toContain("amal@example.com");
    });

    it("answers 404 for a chat that does not exist", async () => {
      expect((await handOff({ id: randomUUID(), email: "amal@example.com" })).status).toBe(404);
    });

    it.each(["RESEND_API_KEY", "LEAD_FROM_EMAIL"])(
      "answers 502 failed without %s, rather than promise a reply that cannot go",
      async (name) => {
        delete process.env[name];
        const id = await startChat();
        const response = await handOff({ id, email: "amal@example.com" });
        expect(response.status).toBe(502);
        expect(await response.json()).toEqual({ error: "failed" });
        expect((await view(id)).email).toBe(false);
        // A number still goes: it needs no email.
        expect((await handOff({ id, phone: "054 375 5150" })).status).toBe(200);
      },
    );

    it.each([
      ["an address without a domain", "amal@"],
      ["a word", "amal"],
      ["an empty address", ""],
      ["an address over 254 characters", `${"a".repeat(64)}@${"b".repeat(186)}.com`],
      ["an address that is not a string", 42],
    ])("answers 400 invalid to %s", async (_name, email) => {
      const id = await startChat();
      const response = await handOff({ id, email });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "invalid" });
      expect((await view(id)).email).toBe(false);
    });

    it("counts against the same three an hour as a number", async () => {
      const ip = "198.19.3.4";
      await handOff({ id: await startChat(), phone: "054 375 5150" }, ip);
      await handOff({ id: await startChat(), email: "a@example.com" }, ip);
      await handOff({ id: await startChat(), email: "b@example.com" }, ip);
      const response = await handOff({ id: await startChat(), email: "c@example.com" }, ip);
      expect(response.status).toBe(429);
    });
  });

  describe("numbers and bodies it refuses", () => {
    it.each([
      ["a UK number", "+44 20 7946 0958"],
      ["a Dubai landline", "04 123 4567"],
      ["a UAE mobile a digit short", "054 375 515"],
      ["letters", "call me"],
      ["an empty number", ""],
      ["a number over 24 characters", `054 375 5150${" ".repeat(13)}`],
    ])("answers 400 invalid to %s, and writes to nobody", async (_name, phone) => {
      const id = await startChat();
      const response = await handOff({ id, phone });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "invalid" });
      expect(sent).toHaveLength(0);
    });

    it.each([
      ["neither a number nor an email", { id: randomUUID() }],
      ["no chat id", { phone: "054 375 5150" }],
      ["a chat id that is not one of ours", { id: "chat:1:m", phone: "054 375 5150" }],
      ["JSON that is not an object", ["054 375 5150"]],
    ])("answers 400 to %s", async (_name, body) => {
      expect((await handOff(body)).status).toBe(400);
      expect(sent).toHaveLength(0);
    });

    it("answers 400 to a body that is not JSON", async () => {
      const response = await handOff("{not json");
      expect(response.status).toBe(400);
      expect(await response.text()).toBe("");
    });

    it("answers 413 to a body over 1024 characters", async () => {
      const id = await startChat();
      const padded = JSON.stringify({ id, phone: "054 375 5150", pad: "x".repeat(1024) });
      expect((await handOff(padded)).status).toBe(413);
      expect(sent).toHaveLength(0);
    });
  });

  describe("calls from other sites", () => {
    it("answers 415 to a body not sent as JSON, and writes to nobody", async () => {
      const id = await startChat();
      const response = await handOff({ id, phone: "054 375 5150" }, freshIp(), {
        "content-type": "text/plain",
      });
      expect(response.status).toBe(415);
      expect(sent).toHaveLength(0);
    });

    it("answers 403 to a call another site's page makes, and writes to nobody", async () => {
      const id = await startChat();
      const response = await handOff({ id, phone: "054 375 5150" }, freshIp(), {
        "sec-fetch-site": "cross-site",
      });
      expect(response.status).toBe(403);
      expect(sent).toHaveLength(0);
    });
  });

  describe("rate limit", () => {
    it("counts one client's hand-offs on every server: three an hour in all", async () => {
      const ip = "198.19.3.9";
      for (let server = 0; server < 3; server += 1) {
        const id = await startChat();
        const response = await handOff(
          { id, email: `v${server}@example.com` },
          ip,
          {},
          await anotherInstance(),
        );
        expect(response.status).toBe(200);
      }
      const id = await startChat();
      const response = await handOff(
        { id, email: "v3@example.com" },
        ip,
        {},
        await anotherInstance(),
      );
      expect(response.status).toBe(429);
      expect(await response.json()).toEqual({ error: "rate" });
    });

    it("answers 429 after three hand-offs an hour from one client", async () => {
      const ip = "198.19.3.1";
      for (let i = 0; i < 3; i += 1) {
        expect((await handOff({ id: await startChat(), phone: "054 375 5150" }, ip)).status).toBe(
          200,
        );
      }
      const id = await startChat();
      const response = await handOff({ id, phone: "054 375 5150" }, ip);
      expect(response.status).toBe(429);
      expect(await response.json()).toEqual({ error: "rate" });
      expect(sent).toHaveLength(0);
    });

    it("does not count a mistyped number against the visitor", async () => {
      const ip = "198.19.3.2";
      const id = await startChat();
      for (let i = 0; i < 5; i += 1) {
        expect((await handOff({ id, phone: "054 375 515" }, ip)).status).toBe(400);
      }
      expect((await handOff({ id, phone: "054 375 5150" }, ip)).status).toBe(200);
    });

    it("keeps serving other clients while one is limited", async () => {
      const ip = "198.19.3.3";
      for (let i = 0; i < 4; i += 1) await handOff({ id: randomUUID(), phone: "054 375 5150" }, ip);
      expect((await handOff({ id: await startChat(), phone: "054 375 5150" })).status).toBe(200);
    });
  });
});
