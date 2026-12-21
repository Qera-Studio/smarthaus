/**
 * @jest-environment node
 */

// Meta's webhook as Meta, or an attacker who found the address, reaches it.
import crypto, { createHmac } from "node:crypto";
import { chatFromEnv, post } from "../../../../lib/chat";
import { GET as poll } from "../../chat/route";
import { GET, maxDuration, POST } from "../route";

const SECRET = "app-secret";
const STAFF = "971500000001";
const VISITOR = "971501234567";

let ipCounter = 0;
const freshIp = () => `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

const sign = (raw: string | Buffer, secret = SECRET) =>
  `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;

function webhook(body: string, signature: string | null = sign(body)) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signature !== null) headers["x-hub-signature-256"] = signature;
  return POST(new Request("https://smarthaus.ae/api/whatsapp", { method: "POST", headers, body }));
}

let wamidSeq = 0;
/** Meta's payload for one change: messages from a number, and receipts. */
const payload = ({
  messages = [],
  statuses = [],
  number = "123",
}: {
  messages?: { from: string; text?: string; replyTo?: string }[];
  statuses?: { id: string; status: string }[];
  /** The app's number it was sent to. */
  number?: string;
}) =>
  JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "1",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { phone_number_id: number },
              messages: messages.map(({ from, text, replyTo }) => ({
                from,
                id: `wamid.in${++wamidSeq}`,
                timestamp: "1",
                ...(text === undefined
                  ? { type: "image", image: { id: "media.1" } }
                  : { type: "text", text: { body: text } }),
                ...(replyTo ? { context: { id: replyTo } } : {}),
              })),
              statuses: statuses.map(({ id, status }) => ({
                id,
                status,
                timestamp: "1",
                recipient_id: STAFF,
              })),
            },
          },
        ],
      },
    ],
  });

/** A chat in progress on the site, with Meta's id for the line staff received. */
async function startChat() {
  const result = await post(chatFromEnv()!, { text: "Do you install?", page: "/", locale: "en" });
  if (!result.ok) throw new Error("expected the chat to start");
  return { id: result.id, wamid: `wamid.${sent.length}` };
}

async function view(id: string) {
  const response = await poll(
    new Request("https://smarthaus.ae/api/chat", {
      headers: { "x-forwarded-for": freshIp(), "x-chat-id": id },
    }),
  );
  return response.json();
}

const env = process.env;
let sent: { to: string; text?: { body: string } }[];

beforeEach(() => {
  process.env = {
    ...env,
    WHATSAPP_TOKEN: "meta-token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_APP_SECRET: SECRET,
    WHATSAPP_VERIFY_TOKEN: "verify-me",
    CHAT_STAFF_NUMBER: STAFF,
    CHAT_ALIAS: "Sara",
  };
  for (const name of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "DEPLOY_ENV"])
    delete process.env[name];
  delete (globalThis as { chatMemory?: unknown }).chatMemory;
  sent = [];
  jest.spyOn(global, "fetch").mockImplementation(async (url, init) => {
    expect(String(url)).toBe("https://graph.facebook.com/v24.0/123/messages");
    sent.push(JSON.parse(String(init?.body)));
    return Response.json({ messages: [{ id: `wamid.${sent.length}` }] });
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  process.env = env;
});

describe("GET /api/whatsapp: Meta's check that the address is ours", () => {
  const verify = (query: Record<string, string>) =>
    GET(new Request(`https://smarthaus.ae/api/whatsapp?${new URLSearchParams(query)}`));
  const check = (mode: string, token: string, challenge: string) =>
    verify({ "hub.mode": mode, "hub.verify_token": token, "hub.challenge": challenge });

  it("echoes the challenge as plain text when the verify token matches", async () => {
    const response = await check("subscribe", "verify-me", "1158201444");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain");
    expect(await response.text()).toBe("1158201444");
  });

  it("answers an empty 200 when Meta sends no challenge", async () => {
    const response = await verify({ "hub.mode": "subscribe", "hub.verify_token": "verify-me" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  it("refuses 403 a caller with the wrong verify token", async () => {
    const response = await check("subscribe", "guess", "x");
    expect(response.status).toBe(403);
    expect(await response.text()).toBe("");
  });

  it("refuses 403 a wrong token of the right length, compared in constant time", async () => {
    const compare = jest.spyOn(crypto, "timingSafeEqual");
    expect((await check("subscribe", "verify-mf", "x")).status).toBe(403);
    expect(compare).toHaveBeenCalledTimes(1);
    expect((await check("subscribe", "verify-me", "x")).status).toBe(200);
    expect(compare).toHaveBeenCalledTimes(2);
  });

  it("refuses 403 a caller without a verify token", async () => {
    expect((await verify({ "hub.mode": "subscribe", "hub.challenge": "x" })).status).toBe(403);
  });

  it("refuses 403 a mode other than subscribe", async () => {
    const response = await check("unsubscribe", "verify-me", "x");
    expect(response.status).toBe(403);
  });

  it.each([
    ["unset", undefined],
    ["empty", ""],
  ])(
    "refuses 403 everyone while the verify token is %s, even a caller who sends none",
    async (_n, token) => {
      if (token === undefined) delete process.env.WHATSAPP_VERIFY_TOKEN;
      else process.env.WHATSAPP_VERIFY_TOKEN = token;
      const response = await check("subscribe", "", "x");
      expect(response.status).toBe(403);
    },
  );
});

describe("POST /api/whatsapp: Meta's webhook", () => {
  it("answers 404 while the chat is not set up", async () => {
    delete process.env.WHATSAPP_APP_SECRET;
    expect((await webhook(payload({}))).status).toBe(404);
  });

  it("puts a staff member's swipe-reply in the chat the box polls, and turns the tick", async () => {
    const { id, wamid } = await startChat();
    const response = await webhook(
      payload({ messages: [{ from: STAFF, text: "Yes, across Dubai.", replyTo: wamid }] }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
    const { messages } = await view(id);
    expect(messages).toEqual([
      expect.objectContaining({ from: "user", text: "Do you install?", tick: "read" }),
      expect.objectContaining({ from: "staff", text: "Yes, across Dubai." }),
    ]);
  });

  it.each(["delivered", "read"])(
    "turns the visitor's tick to %s on Meta's receipt",
    async (status) => {
      const { id, wamid } = await startChat();
      expect((await webhook(payload({ statuses: [{ id: wamid, status }] }))).status).toBe(200);
      const { messages } = await view(id);
      expect(messages[0].tick).toBe(status);
    },
  );

  it("relays a visitor who writes to the chat number straight from WhatsApp to staff", async () => {
    const response = await webhook(payload({ messages: [{ from: VISITOR, text: "Hi there" }] }));
    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(STAFF);
    expect(JSON.stringify(sent[0])).toContain(`on WhatsApp, +${VISITOR}`);
  });

  it("ignores what was sent to another of the app's numbers, Meta's test number say", async () => {
    const response = await webhook(
      payload({ messages: [{ from: VISITOR, text: "Hi there" }], number: "999" }),
    );
    expect(response.status).toBe(200);
    expect(sent).toHaveLength(0);
  });

  it("tells staff a photo does not reach the website chat", async () => {
    const { wamid } = await startChat();
    const response = await webhook(payload({ messages: [{ from: STAFF, replyTo: wamid }] }));
    expect(response.status).toBe(200);
    expect(sent.at(-1)).toMatchObject({
      to: STAFF,
      text: { body: "Only text reaches the website chat." },
    });
  });

  it("answers 200 to a signed call with nothing the chat reads, so Meta does not retry it", async () => {
    const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    expect((await webhook(body)).status).toBe(200);
    expect(sent).toHaveLength(0);
  });

  it("believes a signed payload with Arabic in it", async () => {
    const { id, wamid } = await startChat();
    const body = payload({ messages: [{ from: STAFF, text: "نعم، في كل دبي", replyTo: wamid }] });
    expect((await webhook(body)).status).toBe(200);
    const { messages } = await view(id);
    expect(messages.at(-1)).toMatchObject({ from: "staff", text: "نعم، في كل دبي" });
  });

  describe("calls it refuses", () => {
    it("answers 401 to a call without a signature, and changes nothing", async () => {
      const { id, wamid } = await startChat();
      const body = payload({ messages: [{ from: STAFF, text: "forged", replyTo: wamid }] });
      expect((await webhook(body, null)).status).toBe(401);
      expect((await view(id)).messages).toHaveLength(1);
    });

    it("answers 401 to a call signed with another secret", async () => {
      const body = payload({ messages: [{ from: VISITOR, text: "forged" }] });
      expect((await webhook(body, sign(body, "attacker-secret"))).status).toBe(401);
      expect(sent).toHaveLength(0);
    });

    it("answers 401 to a body changed after it was signed", async () => {
      const original = payload({ statuses: [] });
      const changed = payload({ messages: [{ from: VISITOR, text: "forged" }] });
      expect((await webhook(changed, sign(original))).status).toBe(401);
      expect(sent).toHaveLength(0);
    });

    it("answers 401 to a malformed signature", async () => {
      expect((await webhook(payload({}), "sha256=nope")).status).toBe(401);
    });

    it("answers 400 to a signed body that is not JSON", async () => {
      expect((await webhook("{not json")).status).toBe(400);
    });

    it("answers 413 to a body over 256KB, before checking its signature", async () => {
      const big = JSON.stringify({ pad: "x".repeat(256 * 1024) });
      expect((await webhook(big, null)).status).toBe(413);
    });

    it("takes a signed body of exactly 256KB", async () => {
      const base = JSON.stringify({ pad: "" });
      const body = JSON.stringify({ pad: "x".repeat(256 * 1024 - base.length) });
      expect(Buffer.byteLength(body)).toBe(256 * 1024);
      expect((await webhook(body)).status).toBe(200);
    });

    it("measures the limit in bytes, so Arabic text counts double", async () => {
      const base = JSON.stringify({ pad: "" });
      // Each Arabic letter is two bytes in UTF-8: half as many characters reach the limit.
      const body = JSON.stringify({ pad: "ع".repeat((256 * 1024 - base.length) / 2 + 1) });
      expect(body.length).toBeLessThan(256 * 1024);
      expect((await webhook(body)).status).toBe(413);
    });
  });
});

describe("how long a call may run", () => {
  it("allows 30 seconds, as a message waits up to 10 on its translation", () => {
    expect(maxDuration).toBe(30);
  });
});
