/**
 * @jest-environment node
 */
const resendSend = jest.fn();
jest.mock("resend", () => ({
  Resend: jest.fn(() => ({ emails: { send: resendSend } })),
}));

import { createHash } from "node:crypto";
import { Resend } from "resend";
import {
  chatFromEnv,
  EMAIL_NOTE,
  HANDOFF_NOTE,
  HANDOFF_TEMPLATE,
  HANDOFFS_PER_DAY,
  WHATSAPP_PER_HOUR,
  handOff,
  isChatId,
  MAX_MESSAGES,
  MAX_TEXT,
  post,
  read,
  receive,
  replyByEmail,
  STAFF_TEMPLATE,
  STAFF_TRANSLATED_TEMPLATE,
  allow,
  fromElsewhere,
  type Chat,
} from "../chat";
import { memoryRedis, type Command } from "../chat-store";
import type { Reading } from "../translate";
import { oneLine, type Inbound, type Outgoing } from "../whatsapp";

/**
 * The chat box's server side, end to end against the in-process store and a
 * fake of Meta: what reaches the staff member's phone, what the box shows,
 * and the ticks in between.
 */

const STAFF = "971500000001";
const VISITOR = "971501234567";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const TWO_CHATS =
  "Two chats are open, so this reached nobody. Swipe the message you are answering and send it again.";
const CLOSED =
  "The message you swiped is from no open chat, so this reached nobody. A chat closes a week after its last message.";

function setup() {
  let t = Date.parse("2026-12-14T06:00:00Z");
  const sent: { to: string; message: Outgoing; wamid: string }[] = [];
  const mailed: { to: string; subject: string; text: string }[] = [];
  let refuse = false;
  const chat: Chat = {
    redis: memoryRedis(() => t),
    send: async (to, message) => {
      if (refuse) throw new Error("meta refused");
      const wamid = `wamid.${sent.length + 1}`;
      sent.push({ to, message, wamid });
      return wamid;
    },
    mail: async (to, subject, text) => {
      mailed.push({ to, subject, text });
    },
    staff: STAFF,
    alias: { en: "Sara", ar: "سارة" },
    appSecret: "secret",
    now: () => t,
  };
  return {
    chat,
    sent,
    mailed,
    last: () => sent.at(-1)!,
    advance: (ms: number) => {
      t += ms;
    },
    refuse: (on: boolean) => {
      refuse = on;
    },
  };
}

let wamidSeq = 0;
const staffSays = (text: string | undefined, replyTo?: string): Inbound => ({
  messages: [
    {
      id: `in.${++wamidSeq}`,
      from: STAFF,
      ...(text === undefined ? {} : { text }),
      ...(replyTo ? { replyTo } : {}),
    },
  ],
  statuses: [],
});
const visitorSays = (text: string | undefined, from = VISITOR): Inbound => ({
  messages: [{ id: `in.${++wamidSeq}`, from, ...(text === undefined ? {} : { text }) }],
  statuses: [],
});
const status = (id: string, s: string, at?: number): Inbound => ({
  messages: [],
  statuses: [{ id, status: s, ...(at === undefined ? {} : { at }) }],
});

const input = (text: string, id?: string) => ({
  id,
  text,
  page: "/pricing",
  locale: "en" as const,
});

async function start(s: ReturnType<typeof setup>, text = "Do you install in Arabian Ranches?") {
  const result = await post(s.chat, input(text));
  if (!result.ok) throw new Error("expected the post to go through");
  return result;
}

/** Meta's limit on a template's body, the template's own words included. */
const META_BODY = 1024;

/** The body Meta builds from a staff template, in the words of docs/runbooks/chat-box.md. */
function templateBody(message: Outgoing) {
  if (!("template" in message)) throw new Error("expected a template");
  const [lead, text, english] = message.params.map(oneLine);
  return message.template === STAFF_TRANSLATED_TEMPLATE
    ? `New website message (${lead})\n\n\nOriginal text:\n${text}\n\nTranslated text:\n${english}\n\n\nReply here to answer.`
    : `New website message (${lead})\n\n\n${text}\n\n\nReply here to answer.`;
}

/** A store that throws for the first batch `failing` picks, then works again. */
function blink(s: ReturnType<typeof setup>, failing: (commands: Command[]) => boolean) {
  const store = s.chat.redis;
  let down = true;
  s.chat.redis = async (commands) => {
    if (down && failing(commands)) {
      down = false;
      throw new Error("store down");
    }
    return store(commands);
  };
}

let errors: jest.SpyInstance;
beforeEach(() => {
  errors = jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  errors.mockRestore();
});

describe("allow: a limit every server instance shares", () => {
  it("lets the limit through, then refuses until the window has passed", async () => {
    const s = setup();
    for (let i = 0; i < 3; i++) expect(await allow(s.chat, "someone", 3, 60)).toBe(true);
    expect(await allow(s.chat, "someone", 3, 60)).toBe(false);
    s.advance(60_000);
    expect(await allow(s.chat, "someone", 3, 60)).toBe(true);
  });

  it("counts each name apart", async () => {
    const s = setup();
    expect(await allow(s.chat, "one", 1, 60)).toBe(true);
    expect(await allow(s.chat, "two", 1, 60)).toBe(true);
    expect(await allow(s.chat, "one", 1, 60)).toBe(false);
  });

  it("keeps no address in the store, only a keyed hash of it", async () => {
    // An address hashed without a key is four billion guesses from being read back.
    const s = setup();
    const keys: string[] = [];
    const store = s.chat.redis;
    s.chat.redis = async (commands) => {
      keys.push(...commands.map(([, key]) => String(key)));
      return store(commands);
    };
    await allow(s.chat, "chat:203.0.113.7", 5, 60);
    expect(keys.join(" ")).not.toContain("203.0.113.7");
    const plainHash = createHash("sha256").update("chat:203.0.113.7").digest("hex");
    expect(keys.join(" ")).not.toContain(plainHash.slice(0, 32));
  });
});

describe("fromElsewhere: calls only the site's own pages make", () => {
  const call = (headers: Record<string, string>) =>
    fromElsewhere(new Request("https://smarthaus.ae/api/chat", { method: "POST", headers }));

  it("takes JSON with a charset, and a call with no fetch metadata, which is not a browser's", () => {
    expect(call({ "content-type": "application/json; charset=utf-8" })).toBeNull();
    expect(call({ "content-type": "application/json" })).toBeNull();
  });

  it("refuses a type that merely starts like JSON", () => {
    expect(call({ "content-type": "application/jsonp" })?.status).toBe(415);
  });

  it("refuses a call that names no type at all", () => {
    expect(call({})?.status).toBe(415);
  });
});

describe("isChatId", () => {
  it("accepts the ids the server gives out", () => {
    expect(isChatId(crypto.randomUUID())).toBe(true);
  });

  it.each([
    ["an empty string", ""],
    ["a word", "chat"],
    ["a key with a separator in it", "chat:1:m"],
    ["an upper-case uuid", "3F2A1B4C-1D2E-4F5A-8B6C-7D8E9F0A1B2C"],
    ["a version 1 uuid", "3f2a1b4c-1d2e-1f5a-8b6c-7d8e9f0a1b2c"],
    ["a number", 42],
    ["null", null],
    ["undefined", undefined],
  ])("refuses %s", (_name, value) => {
    expect(isChatId(value)).toBe(false);
  });
});

describe("post: a visitor's message", () => {
  it("starts a chat and gives its id back, with one tick", async () => {
    const s = setup();
    const result = await start(s);
    expect(isChatId(result.id)).toBe(true);
    expect(result.message).toMatchObject({
      from: "user",
      text: "Do you install in Arabian Ranches?",
      tick: "sent",
    });
  });

  it("reaches staff as the template while their window is shut, naming the page", async () => {
    const s = setup();
    await start(s);
    expect(s.sent).toHaveLength(1);
    expect(s.last().to).toBe(STAFF);
    expect(s.last().message).toEqual({
      template: STAFF_TEMPLATE,
      language: "en",
      params: ["smarthaus.ae/pricing", "Do you install in Arabian Ranches?"],
    });
  });

  it("keeps the chat's id for the next message, which names the page it was sent from", async () => {
    const s = setup();
    const { id } = await start(s);
    const next = await post(s.chat, {
      ...input("And how long does it take?", id),
      page: "/ar/packages",
    });
    expect(next).toMatchObject({ ok: true, id });
    expect((s.last().message as { params: string[] }).params).toEqual([
      "smarthaus.ae/ar/packages",
      "And how long does it take?",
    ]);
  });

  it("starts a fresh chat for an id that is not one of ours", async () => {
    const s = setup();
    const result = await post(s.chat, input("hello", "chat:everyone"));
    expect(result.ok && result.id).not.toBe("chat:everyone");
    expect(result.ok && isChatId(result.id)).toBe(true);
  });

  it("sends free text once staff have written to the chat number, inside their 24 hours, two empty lines under the page", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Hi, yes we do."));
    await post(s.chat, input("Great, what does it cost?", id));
    expect(s.last().message).toEqual({
      text: "New website message (smarthaus.ae/pricing)\n\n\nGreat, what does it cost?",
    });
  });

  it("goes back to the template once 24 hours pass with nothing from staff", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Hi"));
    s.advance(24 * HOUR + 1);
    await post(s.chat, input("Still there?", id));
    expect(s.last().message).toMatchObject({ template: STAFF_TEMPLATE });
  });

  it("marks the message failed, and logs it, when Meta refuses", async () => {
    const s = setup();
    s.refuse(true);
    const result = await post(s.chat, input("hello"));
    expect(result.ok && result.message.tick).toBe("failed");
    expect(errors).toHaveBeenCalledWith("[chat] relay to staff failed", expect.any(Error));
    const view = await read(s.chat, (result as { id: string }).id);
    expect(view?.messages[0]?.tick).toBe("failed");
  });

  it("takes a message at any hour, and relays it at once: the box, not the server, says who is away", async () => {
    const s = setup();
    s.advance(16 * HOUR); // 22:00 in Dubai
    const result = await post(s.chat, input("Are you open on Saturdays?"));
    expect(result).toMatchObject({ ok: true });
    expect(s.sent).toHaveLength(1);
  });

  it(`stops a chat at ${MAX_MESSAGES} messages`, async () => {
    const s = setup();
    const { id } = await start(s);
    for (let i = 1; i < MAX_MESSAGES; i++) await post(s.chat, input(`line ${i}`, id));
    const before = s.sent.length;
    expect(await post(s.chat, input("one too many", id))).toEqual({
      ok: false,
      error: "full",
    });
    expect(s.sent).toHaveLength(before);
  });

  it("does not send a message to Claude once the chat is full", async () => {
    const s = setup();
    const { id } = await start(s);
    for (let i = 1; i < MAX_MESSAGES; i++) await post(s.chat, input(`line ${i}`, id));
    const readings: string[] = [];
    s.chat.translator = {
      read: async (text) => {
        readings.push(text);
        return null;
      },
      toArabic: async () => null,
    };
    await post(s.chat, input("one too many", id));
    expect(readings).toEqual([]);
  });

  it("sends free text up to the last moment of staff's 24 hours, and the template from the 24th hour on", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Hi"));
    s.advance(24 * HOUR - 1);
    await post(s.chat, input("Still there?", id));
    expect(s.last().message).toEqual({
      text: "New website message (smarthaus.ae/pricing)\n\n\nStill there?",
    });
    s.advance(1);
    await post(s.chat, input("Hello?", id));
    expect(s.last().message).toMatchObject({ template: STAFF_TEMPLATE });
  });

  it("keeps the longest message the box takes, from a long page, inside Meta's 1024 for the template", async () => {
    const s = setup();
    s.chat.translator = { read: async () => null, toArabic: async () => null };
    await post(s.chat, {
      text: "ع".repeat(MAX_TEXT),
      page: "/ar/blog/how-to-choose-smart-lighting-blinds-and-cameras-for-your-villa",
      locale: "ar",
    });
    const body = templateBody(s.last().message);
    expect(body).toContain("· Arabic, translation failed");
    expect(body.length).toBeLessThanOrEqual(META_BODY);
  });

  it("starts an expired chat afresh under a new id, taking the new page's language for a hand-off", async () => {
    // The box keeps the id in the browser, so a visitor back after a week sends it again.
    const s = setup();
    const started = await post(s.chat, { text: "مرحبا", page: "/ar", locale: "ar" });
    const old = (started as { id: string }).id;
    s.advance(7 * 24 * HOUR + 1);
    const again = await post(s.chat, {
      id: old,
      text: "مرحبا مرة أخرى",
      page: "/ar",
      locale: "ar",
    });
    const id = (again as { id: string }).id;
    expect(id).not.toBe(old);
    expect(await read(s.chat, old)).toBeNull();
    expect((await read(s.chat, id))?.messages.map((m) => m.text)).toEqual(["مرحبا مرة أخرى"]);
    await handOff(s.chat, id, `+${VISITOR}`);
    expect(s.sent.find((m) => m.to === VISITOR)?.message).toMatchObject({
      language: "ar",
      params: ["سارة"],
    });
  });

  it("sends nothing to staff when the message could not be stored", async () => {
    const s = setup();
    blink(s, (commands) => commands.some(([name]) => name === "RPUSH"));
    await expect(post(s.chat, input("hello"))).rejects.toThrow("store down");
    expect(s.sent).toHaveLength(0);
  });

  it("shows a message as sent once Meta has taken it, even when the store blinks just after", async () => {
    // Shown "Not sent · Tap to retry", the visitor would send staff the same question twice.
    const s = setup();
    blink(s, (commands) => commands.some(([, key]) => String(key).startsWith("wamid:")));
    const result = await post(s.chat, input("Do you install in Arabian Ranches?"));
    expect(s.sent).toHaveLength(1);
    expect(result.ok && result.message.tick).toBe("sent");
  });
});

describe("read: the chat as the box shows it", () => {
  it("is null for a chat that does not exist", async () => {
    expect(await read(setup().chat, crypto.randomUUID())).toBeNull();
  });

  it("is null once the chat has expired, seven days on", async () => {
    const s = setup();
    const { id } = await start(s);
    s.advance(7 * 24 * HOUR + 1);
    expect(await read(s.chat, id)).toBeNull();
  });

  it("keeps a chat alive while it is used", async () => {
    const s = setup();
    const { id } = await start(s);
    s.advance(6 * 24 * HOUR);
    await post(s.chat, input("back again", id));
    s.advance(2 * 24 * HOUR);
    expect((await read(s.chat, id))?.messages).toHaveLength(2);
  });

  it("turns one tick into two when Meta says delivered, and blue when read", async () => {
    const s = setup();
    const { id } = await start(s);
    const wamid = s.last().wamid;
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("sent");
    await receive(s.chat, status(wamid, "delivered"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("delivered");
    await receive(s.chat, status(wamid, "read"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("read");
  });

  it("stays blue when delivered arrives after read, as Meta's receipts can", async () => {
    const s = setup();
    const { id } = await start(s);
    const wamid = s.last().wamid;
    await receive(s.chat, status(wamid, "read"));
    await receive(s.chat, status(wamid, "delivered"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("read");
  });

  it("shows failed when Meta reports a failure after accepting", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, status(s.last().wamid, "failed"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("failed");
  });

  it("ignores receipts for messages that are not a chat's, and the 'sent' receipt", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, status("wamid.unknown", "read"));
    await receive(s.chat, status(s.last().wamid, "sent"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("sent");
  });

  describe("when a message was seen", () => {
    const seen = async (s: ReturnType<typeof setup>, id: string) =>
      (await read(s.chat, id))?.messages.filter((m) => m.from === "user").map((m) => m.seenAt);

    it("is the time on Meta's read receipt, not when it was sent", async () => {
      const s = setup();
      const { id, message } = await start(s);
      const readAt = message.at + 7 * MINUTE;
      await receive(s.chat, status(s.last().wamid, "read", readAt));
      expect(await seen(s, id)).toEqual([readAt]);
    });

    it("is when the receipt arrived, for a receipt without a time", async () => {
      const s = setup();
      const { id, message } = await start(s);
      s.advance(3 * MINUTE);
      await receive(s.chat, status(s.last().wamid, "read"));
      expect(await seen(s, id)).toEqual([message.at + 3 * MINUTE]);
    });

    it("is the reply's time, with no receipt: by then it was read", async () => {
      const s = setup();
      const { id, message } = await start(s);
      s.advance(5 * MINUTE);
      await receive(s.chat, staffSays("Yes, we do."));
      expect(await seen(s, id)).toEqual([message.at + 5 * MINUTE]);
    });

    it("is the first reply after it, not a later one", async () => {
      const s = setup();
      const { id, message } = await start(s, "first");
      s.advance(MINUTE);
      await receive(s.chat, staffSays("One moment"));
      s.advance(10 * MINUTE);
      await receive(s.chat, staffSays("Here it is"));
      expect(await seen(s, id)).toEqual([message.at + MINUTE]);
    });

    it("keeps the receipt's time over a reply's, which is later", async () => {
      const s = setup();
      const { id, message } = await start(s);
      await receive(s.chat, status(s.last().wamid, "read", message.at + MINUTE));
      s.advance(30 * MINUTE);
      await receive(s.chat, staffSays("Sorry for the wait"));
      expect(await seen(s, id)).toEqual([message.at + MINUTE]);
    });

    it("is not given for a message only delivered, or one that failed", async () => {
      const s = setup();
      const { id } = await start(s, "delivered");
      await receive(s.chat, status(s.last().wamid, "delivered", Date.now()));
      s.refuse(true);
      await post(s.chat, input("lost", id));
      expect((await read(s.chat, id))?.messages.map((m) => [m.text, m.tick, m.seenAt])).toEqual([
        ["delivered", "delivered", undefined],
        ["lost", "failed", undefined],
      ]);
    });
  });

  it("marks everything before a staff reply read, and nothing after it", async () => {
    const s = setup();
    const { id } = await start(s, "first");
    await post(s.chat, input("second", id));
    await receive(s.chat, staffSays("Hello!"));
    await post(s.chat, input("third", id));
    const view = await read(s.chat, id);
    expect(view?.messages.map((m) => [m.from, m.text, m.tick])).toEqual([
      ["user", "first", "read"],
      ["user", "second", "read"],
      ["staff", "Hello!", undefined],
      ["user", "third", "sent"],
    ]);
  });

  it("keeps a failed message failed even after staff reply", async () => {
    const s = setup();
    s.refuse(true);
    const failed = await post(s.chat, input("lost"));
    s.refuse(false);
    const id = (failed as { id: string }).id;
    await post(s.chat, input("found", id));
    await receive(s.chat, staffSays("Got it"));
    expect((await read(s.chat, id))?.messages.map((m) => m.tick)).toEqual([
      "failed",
      "read",
      undefined,
    ]);
  });

  it("says whether the chat has moved to WhatsApp", async () => {
    const s = setup();
    const { id } = await start(s);
    expect((await read(s.chat, id))?.whatsapp).toBe(false);
    await handOff(s.chat, id, `+${VISITOR}`);
    expect((await read(s.chat, id))?.whatsapp).toBe(true);
  });

  it("says whether the reply will go by email, never the address", async () => {
    const s = setup();
    const { id } = await start(s);
    expect((await read(s.chat, id))?.email).toBe(false);
    await replyByEmail(s.chat, id, "amal@example.com");
    const view = await read(s.chat, id);
    expect(view?.email).toBe(true);
    expect(JSON.stringify(view)).not.toContain("amal@example.com");
  });

  it("applies every receipt in a call, past one for a message that is not a chat's", async () => {
    const s = setup();
    const { id } = await start(s);
    const wamid = s.last().wamid;
    await receive(s.chat, {
      messages: [],
      statuses: [
        { id: "wamid.unknown", status: "read" },
        { id: wamid, status: "sent" },
        { id: wamid, status: "delivered" },
      ],
    });
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("delivered");
  });

  it("shows no status under its own notes, even once staff have read them", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, status(s.last().wamid, "read"));
    const note = (await read(s.chat, id))?.messages.at(-1);
    expect(note).toMatchObject({ from: "note", text: HANDOFF_NOTE });
    expect(note).not.toHaveProperty("tick");
  });

  it("does not take a note for an answer: asking for email leaves the question unseen", async () => {
    const s = setup();
    const { id } = await start(s);
    await replyByEmail(s.chat, id, "amal@example.com");
    const question = (await read(s.chat, id))?.messages[0];
    expect(question).toMatchObject({ from: "user", tick: "sent" });
    expect(question).not.toHaveProperty("seenAt");
  });

  it("keeps a chat seven days from staff's last reply, so the visitor can come back for it", async () => {
    const s = setup();
    const { id } = await start(s);
    s.advance(6 * 24 * HOUR);
    await receive(s.chat, staffSays("Sorry for the wait: yes, we do."));
    s.advance(2 * 24 * HOUR);
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Sorry for the wait: yes, we do.");
  });
});

describe("replyByEmail: the answer by email, after hours", () => {
  it("is refused for a chat that does not exist, and stores nothing", async () => {
    const s = setup();
    const id = crypto.randomUUID();
    expect(await replyByEmail(s.chat, id, "amal@example.com")).toBe("missing");
    expect(await read(s.chat, id)).toBeNull();
  });

  it("leaves a note in the chat, and tells staff nothing: their reply is all that changes", async () => {
    const s = setup();
    const { id } = await start(s);
    const sent = s.sent.length;
    expect(await replyByEmail(s.chat, id, "amal@example.com")).toBe("sent");
    expect((await read(s.chat, id))?.messages.at(-1)).toMatchObject({
      from: "note",
      text: EMAIL_NOTE,
    });
    expect(s.sent).toHaveLength(sent);
  });

  it("happens once per chat: a second address neither replaces the first nor adds a note", async () => {
    const s = setup();
    const { id } = await start(s);
    await replyByEmail(s.chat, id, "amal@example.com");
    expect(await replyByEmail(s.chat, id, "someone@else.example")).toBe("sent");
    expect((await read(s.chat, id))?.messages.filter((m) => m.from === "note")).toHaveLength(1);
    await receive(s.chat, staffSays("Yes, we do."));
    expect(s.mailed.map((m) => m.to)).toEqual(["amal@example.com"]);
  });

  it("keeps the address as long as the chat, and no longer", async () => {
    const s = setup();
    const { id } = await start(s);
    await replyByEmail(s.chat, id, "amal@example.com");
    s.advance(7 * 24 * HOUR + 1);
    expect(await s.chat.redis([["HGETALL", `chat:${id}:i`]])).toEqual([[]]);
  });
});

describe("receive: a staff reply to a chat that asked for email", () => {
  it("is shown in the chat and emailed, from the alias, with the reply in full", async () => {
    const s = setup();
    const { id } = await start(s);
    await replyByEmail(s.chat, id, "amal@example.com");
    await receive(s.chat, staffSays("Yes, we install there. Shall I call you?"));
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe(
      "Yes, we install there. Shall I call you?",
    );
    expect(s.mailed).toEqual([
      {
        to: "amal@example.com",
        subject: "Sara from Smarthaus answered your question",
        text: expect.stringContaining("Yes, we install there. Shall I call you?"),
      },
    ]);
  });

  it("is emailed in Arabic, under the Arabic alias, for a chat from the Arabic site", async () => {
    const s = setup();
    const started = await post(s.chat, { text: "مرحبا", page: "/", locale: "ar" });
    await replyByEmail(s.chat, (started as { id: string }).id, "amal@example.com");
    await receive(s.chat, staffSays("أهلًا"));
    expect(s.mailed[0]?.subject).toBe("ردّ سارة من Smarthaus على سؤالك");
  });

  it("ends by telling someone who never asked that they can ignore it, in the chat's language", async () => {
    const s = setup();
    const { id } = await start(s);
    await replyByEmail(s.chat, id, "amal@example.com");
    await receive(s.chat, staffSays("Yes."));
    expect(s.mailed[0]?.text.split("\n\n").slice(-2)).toEqual([
      "Reply to this email to carry on.",
      "Didn’t ask this on smarthaus.ae? Someone may have typed your address by mistake, so you can ignore this email.",
    ]);

    const a = setup();
    const started = await post(a.chat, { text: "مرحبا", page: "/", locale: "ar" });
    await replyByEmail(a.chat, (started as { id: string }).id, "amal@example.com");
    await receive(a.chat, staffSays("أهلًا"));
    expect(a.mailed[0]?.text.split("\n\n").at(-1)).toBe(
      "لم تسأل هذا في smarthaus.ae؟ ربما كتب أحدهم عنوانك عن طريق الخطأ، فيمكنك تجاهل هذه الرسالة.",
    );
  });

  it("goes by email every time staff answer, not only the first", async () => {
    const s = setup();
    const { id } = await start(s);
    await replyByEmail(s.chat, id, "amal@example.com");
    await receive(s.chat, staffSays("Yes."));
    await receive(s.chat, staffSays("And it takes two days."));
    expect(s.mailed).toHaveLength(2);
  });

  it("is not emailed for a chat that gave no address", async () => {
    const s = setup();
    await start(s);
    await receive(s.chat, staffSays("Yes."));
    expect(s.mailed).toHaveLength(0);
  });

  it("is still shown, and logged, when the email is refused", async () => {
    const s = setup();
    const { id } = await start(s);
    await replyByEmail(s.chat, id, "amal@example.com");
    s.chat.mail = async () => {
      throw new Error("resend refused");
    };
    await expect(receive(s.chat, staffSays("Yes."))).resolves.toBeUndefined();
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Yes.");
    expect(errors).toHaveBeenCalledWith("[chat] reply by email failed", expect.any(Error));
  });

  it("is kept in the chat when the site has no email set up", async () => {
    const s = setup();
    const { id } = await start(s);
    await replyByEmail(s.chat, id, "amal@example.com");
    delete s.chat.mail;
    await receive(s.chat, staffSays("Yes."));
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Yes.");
    expect(s.mailed).toHaveLength(0);
  });
});

describe("receive: staff replies", () => {
  it("puts a plain reply in the last chat sent to staff", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Yes, we do. Which community?"));
    const view = await read(s.chat, id);
    expect(view?.messages.at(-1)).toMatchObject({
      from: "staff",
      text: "Yes, we do. Which community?",
    });
  });

  it("puts a swipe-reply in the chat it swiped, not the latest one", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    const firstWamid = s.last().wamid;
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("This is for you, first visitor", firstWamid));
    expect((await read(s.chat, first.id))?.messages.at(-1)?.text).toBe(
      "This is for you, first visitor",
    );
    expect((await read(s.chat, second.id))?.messages).toHaveLength(1);
  });

  it("reaches nobody when the swiped message is from no open chat, and says so", async () => {
    // A swipe on a week-old message must not land in whichever chat wrote last.
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("hello", "wamid.from-elsewhere"));
    expect(s.last().message).toEqual({ text: CLOSED });
    expect((await read(s.chat, id))?.messages).toHaveLength(1);
  });

  it("drops a reply when there has never been a chat", async () => {
    const s = setup();
    await receive(s.chat, staffSays("anyone?"));
    expect(s.sent).toHaveLength(0);
  });

  it("stores a message Meta delivers twice only once", async () => {
    const s = setup();
    const { id } = await start(s);
    const twice = staffSays("only once please");
    await receive(s.chat, twice);
    await receive(s.chat, twice);
    expect((await read(s.chat, id))?.messages.filter((m) => m.from === "staff")).toHaveLength(1);
  });

  it("tells staff that only text reaches the site, and shows the visitor nothing", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays(undefined));
    expect(s.last()).toMatchObject({
      to: STAFF,
      message: { text: "Only text reaches the website chat." },
    });
    expect((await read(s.chat, id))?.messages).toHaveLength(1);
  });

  it("does not throw when that notice itself is refused", async () => {
    const s = setup();
    await start(s);
    s.refuse(true);
    await expect(receive(s.chat, staffSays(undefined))).resolves.toBeUndefined();
  });

  it("handles a message Meta sends again after the store failed the first time", async () => {
    const s = setup();
    const { id } = await start(s);
    const store = s.chat.redis;
    let down = true;
    s.chat.redis = async (commands) => {
      if (down && commands.some(([name]) => name === "RPUSH")) {
        down = false;
        throw new Error("store down");
      }
      return store(commands);
    };
    const reply = staffSays("Sorry, here it is");
    await expect(receive(s.chat, reply)).rejects.toThrow("store down");
    await receive(s.chat, reply);
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Sorry, here it is");
  });

  it("still reports the first failure when unmarking the message fails too", async () => {
    const s = setup();
    await start(s);
    const store = s.chat.redis;
    s.chat.redis = async (commands) => {
      if (commands.some(([name]) => name === "RPUSH")) throw new Error("store down");
      if (commands.some(([name]) => name === "DEL")) throw new Error("still down");
      return store(commands);
    };
    await expect(receive(s.chat, staffSays("Hello"))).rejects.toThrow("store down");
  });

  it("handles receipts and messages in one call", async () => {
    const s = setup();
    const { id } = await start(s);
    const wamid = s.last().wamid;
    await receive(s.chat, {
      statuses: [{ id: wamid, status: "read" }],
      messages: staffSays("Morning!").messages,
    });
    const view = await read(s.chat, id);
    expect(view?.messages.map((m) => m.tick ?? m.text)).toEqual(["read", "Morning!"]);
  });

  it("handles the new messages in a call that repeats one already handled", async () => {
    const s = setup();
    const { id } = await start(s);
    const handled = staffSays("First answer");
    await receive(s.chat, handled);
    await receive(s.chat, {
      statuses: [],
      messages: [...handled.messages, ...staffSays("Second answer").messages],
    });
    const replies = (await read(s.chat, id))?.messages.filter((m) => m.from === "staff");
    expect(replies?.map((m) => m.text)).toEqual(["First answer", "Second answer"]);
  });

  it("opens staff's window even when what they send reaches no chat", async () => {
    const s = setup();
    await receive(s.chat, staffSays("Morning, on duty"));
    await start(s);
    expect(s.last().message).toEqual({
      text: "New website message (smarthaus.ae/pricing)\n\n\nDo you install in Arabian Ranches?",
    });
  });

  it("leaves a plain reply with the earlier chat when the later one never reached staff", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    s.refuse(true);
    const lost = await post(s.chat, input("from the second visitor"));
    s.refuse(false);
    await receive(s.chat, staffSays("Yes, we do."));
    expect((await read(s.chat, first.id))?.messages.at(-1)?.text).toBe("Yes, we do.");
    expect((await read(s.chat, (lost as { id: string }).id))?.messages).toHaveLength(1);
  });
});

describe("handOff: carrying on in WhatsApp", () => {
  it("is refused for a chat that does not exist, and sends nothing", async () => {
    const s = setup();
    expect(await handOff(s.chat, crypto.randomUUID(), `+${VISITOR}`)).toBe("missing");
    expect(s.sent).toHaveLength(0);
  });

  it("writes to the visitor first, with the template, as the alias", async () => {
    const s = setup();
    const { id } = await start(s);
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("sent");
    const toVisitor = s.sent.find((m) => m.to === VISITOR);
    expect(toVisitor?.message).toEqual({
      template: HANDOFF_TEMPLATE,
      language: "en",
      params: ["Sara"],
    });
  });

  it("writes in Arabic, with the Arabic alias, for a chat from the Arabic site", async () => {
    const s = setup();
    const started = await post(s.chat, { text: "مرحبا", page: "/", locale: "ar" });
    await handOff(s.chat, (started as { id: string }).id, `+${VISITOR}`);
    expect(s.sent.find((m) => m.to === VISITOR)?.message).toEqual({
      template: HANDOFF_TEMPLATE,
      language: "ar",
      params: ["سارة"],
    });
  });

  it("leaves a note in the chat, and tells staff the number", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    expect((await read(s.chat, id))?.messages.at(-1)).toMatchObject({
      from: "note",
      text: HANDOFF_NOTE,
    });
    const toStaff = s.last();
    expect(toStaff.to).toBe(STAFF);
    expect((toStaff.message as { params: string[] }).params[0]).toBe(
      `#${id.slice(0, 4).toUpperCase()} · asked to carry on in WhatsApp, +${VISITOR}`,
    );
  });

  it("happens once per chat: a second request sends nothing more", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    const count = s.sent.length;
    expect(await handOff(s.chat, id, "+971509999999")).toBe("sent");
    expect(s.sent).toHaveLength(count);
  });

  it("sends one message when the visitor asks twice at once", async () => {
    const s = setup();
    const { id } = await start(s);
    const asked = [handOff(s.chat, id, `+${VISITOR}`), handOff(s.chat, id, `+${VISITOR}`)];
    expect(await Promise.all(asked)).toEqual(["sent", "sent"]);
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1);
  });

  it("says sent once Meta has taken it, even when the store blinks just after, and never sends twice", async () => {
    const s = setup();
    const { id } = await start(s);
    blink(s, (commands) => commands.some(([, key]) => String(key).startsWith("handoff:")));
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("sent");
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("sent");
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1);
  });

  it("writes to a number once a week, however many chats give it, and tells staff why", async () => {
    // Anyone can type anyone's number: this is the most one person can be sent.
    const s = setup();
    const first = await start(s, "from the first visitor");
    const second = await start(s, "from someone else");
    expect(await handOff(s.chat, first.id, `+${VISITOR}`)).toBe("sent");
    expect(await handOff(s.chat, second.id, `+${VISITOR}`)).toBe("sent");
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1);
    expect((s.last().message as { params: string[] }).params[1]).toMatch(
      /^We wrote to this number for another chat this week, so not again\./,
    );
    s.advance(7 * 24 * HOUR + 1);
    const third = await start(s, "a week on");
    await handOff(s.chat, third.id, `+${VISITOR}`);
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(2);
  });

  it(`writes to at most ${HANDOFFS_PER_DAY} numbers a day, and then says it failed`, async () => {
    const s = setup();
    const number = (i: number) => `+9715${String(i).padStart(8, "0")}`;
    for (let i = 0; i < HANDOFFS_PER_DAY; i++) {
      const { id } = await start(s, `visitor ${i}`);
      expect(await handOff(s.chat, id, number(i))).toBe("sent");
    }
    const { id } = await start(s, "one too many");
    const before = s.sent.length;
    expect(await handOff(s.chat, id, number(HANDOFFS_PER_DAY))).toBe("failed");
    expect(s.sent).toHaveLength(before);
    expect((await read(s.chat, id))?.whatsapp).toBe(false);
    s.advance(24 * HOUR + 1);
    const { id: tomorrow } = await start(s, "tomorrow");
    expect(await handOff(s.chat, tomorrow, number(HANDOFFS_PER_DAY))).toBe("sent");
  });

  it("can be asked again after a refusal, and the number is not used up", async () => {
    const s = setup();
    const { id } = await start(s);
    s.refuse(true);
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("failed");
    s.refuse(false);
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("sent");
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1);
  });

  it("reports a refusal, logs it, and leaves the chat as it was", async () => {
    const s = setup();
    const { id } = await start(s);
    s.refuse(true);
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("failed");
    expect(errors).toHaveBeenCalledWith("[chat] hand-off failed", expect.any(Error));
    const view = await read(s.chat, id);
    expect(view?.whatsapp).toBe(false);
    expect(view?.messages).toHaveLength(1);
  });

  it("relays the visitor's WhatsApp answer as a chat of its own, naming the web chat as unverified", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi Sara, it's me from the website"));
    const [lead, text] = (s.last().message as { params: string[] }).params;
    expect(lead).toMatch(
      new RegExp(
        `^#[0-9A-F]{4} · on WhatsApp, \\+${VISITOR}, number given in #${id.slice(0, 4).toUpperCase()}, not verified$`,
      ),
    );
    expect(text).toBe("Hi Sara, it's me from the website");
  });

  it("keeps every web chat that gave the same number, so a later one cannot replace the first", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    const second = await start(s, "from someone else");
    await handOff(s.chat, first.id, `+${VISITOR}`);
    await handOff(s.chat, second.id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi"));
    const [lead] = (s.last().message as { params: string[] }).params;
    const [a, b] = [first.id, second.id].map((id) => id.slice(0, 4).toUpperCase());
    expect(lead).toMatch(new RegExp(`, number given in #${a}, #${b}, not verified$`));
  });

  it("names at most the last three web chats that gave the number", async () => {
    const s = setup();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const { id } = await start(s, `visitor ${i}`);
      await handOff(s.chat, id, `+${VISITOR}`);
      ids.push(id.slice(0, 4).toUpperCase());
    }
    await receive(s.chat, visitorSays("Hi"));
    const [lead] = (s.last().message as { params: string[] }).params;
    expect(lead).toMatch(
      new RegExp(`, number given in #${ids.slice(1).join(", #")}, not verified$`),
    );
  });

  it("never shows the web chat what was written from the number it was given", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi Sara, it's me from the website"));
    expect((await read(s.chat, id))?.messages.map((m) => m.from)).toEqual(["user", "note"]);
  });

  it("never sends a web chat's replies to the number it was handed to", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi"));
    await receive(s.chat, staffSays("On the site", s.sent[0]!.wamid));
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1); // the template only
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("On the site");
  });

  it("sends a reply swiped on the WhatsApp chat to the visitor's WhatsApp", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi, here now"));
    await receive(s.chat, staffSays("Great, let's continue here.", s.last().wamid));
    expect(s.last()).toMatchObject({
      to: VISITOR,
      message: { text: "Great, let's continue here." },
    });
    expect((await read(s.chat, id))?.messages.at(-1)?.from).toBe("note");
  });

  it("keeps a reply on the site while the visitor has not yet written on WhatsApp", async () => {
    // Free text to them is refused by Meta until they open the window.
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, staffSays("Did my message reach you?", s.sent[0]!.wamid));
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1); // the template only
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Did my message reach you?");
  });

  it("stops sending to the visitor's WhatsApp 24 hours after they last wrote", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi"));
    const relay = s.last().wamid;
    s.advance(24 * HOUR + 1);
    await receive(s.chat, staffSays("Following up", relay));
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1);
  });

  it("logs, and does not throw, when a reply to the visitor's WhatsApp is refused", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi"));
    const relay = s.last().wamid;
    const send = s.chat.send;
    s.chat.send = async (to, message) => {
      if (to === VISITOR) throw new Error("meta refused");
      return send(to, message);
    };
    await expect(receive(s.chat, staffSays("Hello", relay))).resolves.toBeUndefined();
    expect(errors).toHaveBeenCalledWith(
      "[chat] reply to visitor's WhatsApp failed",
      expect.any(Error),
    );
  });

  it("reports the hand-off made once the visitor is written to, even when telling staff fails", async () => {
    const s = setup();
    const { id } = await start(s);
    const send = s.chat.send;
    s.chat.send = async (to, message) => {
      if (to === STAFF) throw new Error("meta refused");
      return send(to, message);
    };
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("sent");
    expect((await read(s.chat, id))?.whatsapp).toBe(true);
    expect(errors).toHaveBeenCalledWith("[chat] relay to staff failed", expect.any(Error));
  });

  it("forgets which web chat gave a number once seven days pass, as it forgets the chat", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    s.advance(7 * 24 * HOUR + 1);
    await receive(s.chat, visitorSays("Hi, sorry for the delay"));
    const [lead] = (s.last().message as { params: string[] }).params;
    expect(lead).toMatch(new RegExp(`^#[0-9A-F]{4} · on WhatsApp, \\+${VISITOR}$`));
  });
});

describe("receive: an unswiped reply, only where it cannot be the wrong chat", () => {
  it("reaches nobody while two chats wait, and staff are told to swipe", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("Which one is this for?"));
    expect(s.last()).toMatchObject({ to: STAFF, message: { text: TWO_CHATS } });
    expect((await read(s.chat, first.id))?.messages).toHaveLength(1);
    expect((await read(s.chat, second.id))?.messages).toHaveLength(1);
  });

  it("still lets a swiped reply through", async () => {
    const s = setup();
    await start(s, "from the first visitor");
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("For you", s.last().wamid));
    expect((await read(s.chat, second.id))?.messages.at(-1)?.text).toBe("For you");
  });

  it("reaches nobody in the morning when two visitors wrote overnight, however long ago", async () => {
    // Someone writing "hi" after a real visitor must not receive the answer meant for them.
    const s = setup();
    const visitor = await start(s, "Quote for villa 12, please");
    s.advance(5 * MINUTE);
    const other = await start(s, "hi");
    s.advance(10 * HOUR);
    await receive(s.chat, staffSays("Hi Ahmed, villa 12 comes to AED 85,000"));
    expect(s.last().message).toEqual({ text: TWO_CHATS });
    expect((await read(s.chat, visitor.id))?.messages).toHaveLength(1);
    expect((await read(s.chat, other.id))?.messages).toHaveLength(1);
  });

  it("carries on with the chat staff are answering", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Yes, we do."));
    s.advance(2 * HOUR);
    await receive(s.chat, staffSays("Also: installation is included."));
    const replies = (await read(s.chat, id))?.messages.filter((m) => m.from === "staff");
    expect(replies?.map((m) => m.text)).toEqual(["Yes, we do.", "Also: installation is included."]);
  });

  it("reaches nobody when another chat wrote since staff's last answer, however long after", async () => {
    // Writing every few minutes, someone else must not catch a follow-up meant for the visitor.
    const s = setup();
    const visitor = await start(s, "from the visitor");
    await receive(s.chat, staffSays("Yes, we do."));
    s.advance(MINUTE);
    const other = await start(s, "hi");
    s.advance(HOUR);
    await receive(s.chat, staffSays("Also: your villa's price includes installation."));
    expect(s.last().message).toEqual({ text: TWO_CHATS });
    expect((await read(s.chat, visitor.id))?.messages).toHaveLength(2);
    expect((await read(s.chat, other.id))?.messages).toHaveLength(1);
  });

  it("needs one swipe to answer a new chat, the next day too, then carries on with it", async () => {
    const s = setup();
    await start(s, "from yesterday's visitor");
    await receive(s.chat, staffSays("Yes, we do."));
    s.advance(24 * HOUR);
    const today = await start(s, "from today's visitor");
    await receive(s.chat, staffSays("Morning!"));
    expect(s.last().message).toEqual({ text: TWO_CHATS });
    await receive(s.chat, staffSays("Morning!", s.sent.at(-2)!.wamid));
    await receive(s.chat, staffSays("Which community?"));
    const replies = (await read(s.chat, today.id))?.messages.filter((m) => m.from === "staff");
    expect(replies?.map((m) => m.text)).toEqual(["Morning!", "Which community?"]);
  });

  it("reaches nobody when staff swiped one chat and the other wrote last", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    const firstWamid = s.last().wamid;
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("For the first", firstWamid));
    await receive(s.chat, staffSays("And for whom is this?"));
    expect(s.last().message).toEqual({ text: TWO_CHATS });
    expect((await read(s.chat, first.id))?.messages).toHaveLength(2);
    expect((await read(s.chat, second.id))?.messages).toHaveLength(1);
  });

  it("needs a swipe to answer the WhatsApp chat a hand-off starts, a chat of its own", async () => {
    // The number was never shown to be the visitor's: the answer on WhatsApp is a new person until staff say otherwise.
    const s = setup();
    const web = await start(s, "from the website");
    await receive(s.chat, staffSays("Yes, we do."));
    await handOff(s.chat, web.id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi, it's me from the website"));
    await receive(s.chat, staffSays("Great, which villa?"));
    expect(s.last().message).toEqual({ text: TWO_CHATS });
    await receive(s.chat, staffSays("Great, which villa?", s.sent.at(-2)!.wamid));
    expect(s.last()).toMatchObject({ to: VISITOR, message: { text: "Great, which villa?" } });
  });

  it("is not set off by the same chat writing twice", async () => {
    const s = setup();
    const { id } = await start(s);
    await post(s.chat, input("and another thing", id));
    await receive(s.chat, staffSays("Both noted"));
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Both noted");
  });

  it("is set off again when the earlier chat writes after the later one", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    s.advance(40 * MINUTE);
    const second = await start(s, "from the second visitor");
    s.advance(5 * MINUTE);
    await post(s.chat, input("first visitor again", first.id));
    await receive(s.chat, staffSays("Which of you?"));
    expect(s.last().message).toEqual({ text: TWO_CHATS });
    expect((await read(s.chat, first.id))?.messages).toHaveLength(2);
    expect((await read(s.chat, second.id))?.messages).toHaveLength(1);
  });

  it("reaches nobody when the swipe is on a message from no open chat, even with two open", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("Swiped on an old notice", "wamid.from-elsewhere"));
    expect(s.last().message).toEqual({ text: CLOSED });
    expect((await read(s.chat, first.id))?.messages).toHaveLength(1);
    expect((await read(s.chat, second.id))?.messages).toHaveLength(1);
  });
});

describe("receive: someone writing to the chat number directly", () => {
  it("opens a chat for them and relays it to staff", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("Saw your van, do you do CCTV?", "971555555555"));
    const relayed = s.last();
    expect(relayed.to).toBe(STAFF);
    const [lead, text] = (relayed.message as { params: string[] }).params;
    expect(lead).toMatch(/^#[0-9A-F]{4} · on WhatsApp, \+971555555555$/);
    expect(text).toBe("Saw your van, do you do CCTV?");
  });

  it("keeps their later messages in the same chat", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("one", "971555555555"));
    const firstLead = (s.last().message as { params: string[] }).params[0]!;
    await receive(s.chat, visitorSays("two", "971555555555"));
    const secondLead = (s.last().message as { params: string[] }).params[0]!;
    expect(secondLead.slice(0, 5)).toBe(firstLead.slice(0, 5));
  });

  it("answers their reply on WhatsApp, inside the window they opened", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("Hello?", "971555555555"));
    await receive(s.chat, staffSays("Hi! How can we help?"));
    expect(s.last()).toMatchObject({
      to: "971555555555",
      message: { text: "Hi! How can we help?" },
    });
  });

  it("ignores a photo or voice note from them", async () => {
    const s = setup();
    await receive(s.chat, visitorSays(undefined, "971555555555"));
    expect(s.sent).toHaveLength(0);
  });

  it("does not open staff's window: only staff writing to the chat number does", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("Hello?", "971555555555"));
    await start(s);
    expect(s.last().message).toMatchObject({ template: STAFF_TEMPLATE });
  });

  it("answers on their WhatsApp up to the last moment of their 24 hours, and not from the 24th hour", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("Hi", "971555555555"));
    const relay = s.last().wamid;
    s.advance(24 * HOUR - 1);
    await receive(s.chat, staffSays("Still with us?", relay));
    s.advance(1);
    await receive(s.chat, staffSays("Following up", relay));
    const toThem = s.sent.filter((m) => m.to === "971555555555");
    expect(toThem.map((m) => m.message)).toEqual([{ text: "Still with us?" }]);
  });

  it("keeps their number with the chat while they keep writing, so replies reach them a week on", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("Hello?", "971555555555"));
    s.advance(6 * 24 * HOUR);
    await receive(s.chat, visitorSays("Any news?", "971555555555"));
    s.advance(2 * 24 * HOUR);
    await receive(s.chat, visitorSays("Still keen", "971555555555"));
    await receive(s.chat, staffSays("Yes, Thursday works.", s.last().wamid));
    expect(s.last()).toMatchObject({
      to: "971555555555",
      message: { text: "Yes, Thursday works." },
    });
  });

  it("forgets what they wrote seven days after their last message, as the privacy policy says", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("We live at 12 Street, Al Barsha", "971555555555"));
    const [target] = await s.chat.redis([["GET", `wamid:${s.last().wamid}`]]);
    const id = String(target).split(" ")[0]!;
    expect(await read(s.chat, id)).not.toBeNull();
    s.advance(7 * 24 * HOUR + 1);
    expect(await read(s.chat, id)).toBeNull();
  });

  it("still answers on WhatsApp someone who writes again after a quiet week, once their chat is gone", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("Hello?", "971555555555"));
    s.advance(7 * 24 * HOUR + 1);
    await receive(s.chat, visitorSays("Me again", "971555555555"));
    await receive(s.chat, staffSays("Welcome back!", s.last().wamid));
    expect(s.last()).toMatchObject({ to: "971555555555", message: { text: "Welcome back!" } });
  });

  it(`relays at most ${WHATSAPP_PER_HOUR} messages an hour from one number, and keeps none past that`, async () => {
    // Every message costs a reading by Claude and a buzz on staff's phone.
    const s = setup();
    for (let i = 0; i <= WHATSAPP_PER_HOUR; i++) {
      await receive(s.chat, visitorSays(`message ${i}`, "971555555555"));
    }
    const relayed = s.sent.filter((m) => m.to === STAFF);
    expect(relayed).toHaveLength(WHATSAPP_PER_HOUR);
    s.advance(HOUR + 1);
    await receive(s.chat, visitorSays("an hour on", "971555555555"));
    expect(s.sent.filter((m) => m.to === STAFF)).toHaveLength(WHATSAPP_PER_HOUR + 1);
  });

  it("starts a new chat for a WhatsApp number once its chat is full", async () => {
    const s = setup();
    const refs = new Set<string>();
    for (let i = 0; i <= MAX_MESSAGES; i++) {
      s.advance(5 * MINUTE);
      await receive(s.chat, visitorSays(`message ${i}`, "971555555555"));
      refs.add(/#([0-9A-F]{4})/.exec(JSON.stringify(s.last().message))![1]!);
    }
    expect(refs.size).toBe(2);
  });

  it("keeps the controls that reorder text out of what reaches staff", async () => {
    // U+202E shows "+971 50 123 4567" backwards, and staff would call the wrong number.
    const s = setup();
    await receive(
      s.chat,
      visitorSays("Call me on \u202E7654 321 05 179+\u202C please", "971555555555"),
    );
    const relayed = JSON.stringify(s.last().message);
    expect(relayed).toContain("Call me on 7654 321 05 179+ please");
    expect(relayed).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
  });

  it("keeps a long WhatsApp message inside Meta's 1024 when it reaches staff as the template", async () => {
    // WhatsApp lets them send 4,096 characters; the box's own cap (MAX_TEXT) never sees these.
    const s = setup();
    const long =
      "We have a four-bedroom villa in Arabian Ranches and want lighting, blinds and cameras. ".repeat(
        20,
      );
    await receive(s.chat, visitorSays(long, "971555555555"));
    const relayed = s.last().message;
    expect((relayed as { params: string[] }).params[1]).toMatch(/^We have a four-bedroom villa/);
    expect(templateBody(relayed).length).toBeLessThanOrEqual(META_BODY);
  });

  it("keeps the longest WhatsApp message inside WhatsApp's 4096 when it reaches staff as text", async () => {
    const s = setup();
    await receive(s.chat, staffSays("Morning, on duty"));
    const longest = "Please call me about cameras for the villa. ".repeat(100).slice(0, 4096);
    await receive(s.chat, visitorSays(longest, "971555555555"));
    const { text } = s.last().message as { text: string };
    expect(text).toMatch(/^New website message \(#[0-9A-F]{4} · on WhatsApp, \+971555555555\)/);
    expect(text.length).toBeLessThanOrEqual(4096);
  });
});

describe("in Arabic: every visitor message read by Claude, replies translated back", () => {
  const AR = "هل تركبون في المرابع العربية؟";
  const EN = "Do you install in Arabian Ranches?";
  const LABEL = "مترجمة آليًا من الإنجليزية";
  const fromArabicSite = (text: string, id?: string) => ({
    id,
    text,
    page: "/ar",
    locale: "ar" as const,
  });

  /** A stand-in for Claude: `read` answers what it is told to, `toArabic` marks its input. */
  function translating(
    s: ReturnType<typeof setup>,
    first: Reading | null = { english: EN, replyIn: "ar" },
  ) {
    let reading = first;
    let arabicFails = false;
    const calls = { read: [] as string[], toArabic: [] as string[] };
    s.chat.translator = {
      read: async (text) => {
        calls.read.push(text);
        return reading;
      },
      toArabic: async (text) => {
        calls.toArabic.push(text);
        return arabicFails ? null : `[ar] ${text}`;
      },
    };
    return {
      calls,
      reads: (next: Reading | null) => {
        reading = next;
      },
      arabicFails: () => {
        arabicFails = true;
      },
    };
  }

  async function startIn(s: ReturnType<typeof setup>, input: Parameters<typeof post>[1]) {
    const result = await post(s.chat, input);
    if (!result.ok) throw new Error("expected the post to go through");
    return result;
  }

  const params = (s: ReturnType<typeof setup>) => (s.last().message as { params: string[] }).params;

  describe("to staff", () => {
    // Claude's English for 4,096 characters of Arabic can run longer than the Arabic.
    const LONG_AR = "نريد إضاءة ذكية وستائر وكاميرات للفيلا. ".repeat(110).slice(0, 4096);
    const LONG_EN = "We want smart lighting, curtains and cameras for the villa. ".repeat(120);

    it("keeps a long message and its longer translation inside Meta's 1024 as the template", async () => {
      const s = setup();
      translating(s, { english: LONG_EN, replyIn: "ar" });
      await receive(s.chat, visitorSays(LONG_AR, "971555555555"));
      const relayed = s.last().message;
      expect(templateBody(relayed).length).toBeLessThanOrEqual(META_BODY);
      const [, original, english] = (relayed as { params: string[] }).params;
      expect(original).toMatch(/^نريد إضاءة ذكية/);
      expect(english).toMatch(/^We want smart lighting/);
      expect(english).toMatch(/…$/);
    });

    it("keeps a long message and its longer translation inside WhatsApp's 4096 as text, both labelled", async () => {
      const s = setup();
      translating(s, { english: LONG_EN, replyIn: "ar" });
      await receive(s.chat, staffSays("Morning, on duty"));
      await receive(s.chat, visitorSays(LONG_AR, "971555555555"));
      const { text } = s.last().message as { text: string };
      expect(text.length).toBeLessThanOrEqual(4096);
      expect(text).toMatch(/\n\nOriginal text:\nنريد إضاءة ذكية/);
      expect(text).toMatch(/\n\nTranslated text:\nWe want smart lighting/);
    });

    it("keeps the controls that reorder text out of Claude's English too", async () => {
      const s = setup();
      translating(s, { english: "Call me on \u202E7654 321 05 179+\u202C", replyIn: "ar" });
      await startIn(s, fromArabicSite(AR));
      expect(JSON.stringify(s.last().message)).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
    });

    it("reaches staff as the translated template while their window is shut: page, original, translation", async () => {
      const s = setup();
      translating(s);
      await startIn(s, fromArabicSite(AR));
      expect(s.last().message).toEqual({
        template: STAFF_TRANSLATED_TEMPLATE,
        language: "en",
        params: ["smarthaus.ae/ar", AR, EN],
      });
    });

    it("reaches staff as text inside their window, the original marked as such above the translation", async () => {
      const s = setup();
      const t = translating(s);
      const { id } = await startIn(s, fromArabicSite(AR));
      await receive(s.chat, staffSays("Hi"));
      t.reads({ english: "How much is it?", replyIn: "ar" });
      await post(s.chat, fromArabicSite("كم السعر؟", id));
      expect(s.last().message).toEqual({
        text: "New website message (smarthaus.ae/ar)\n\n\nOriginal text:\nكم السعر؟\n\nTranslated text:\nHow much is it?",
      });
    });

    it("keeps the visitor's message as they typed it, in the box and in the answer to the post", async () => {
      const s = setup();
      translating(s);
      const result = await startIn(s, fromArabicSite(AR));
      expect(result.message.text).toBe(AR);
      expect((await read(s.chat, result.id))?.messages[0]?.text).toBe(AR);
    });

    it("reads every message, English too, and relays one with nothing to translate exactly as today", async () => {
      const s = setup();
      const t = translating(s, { english: null, replyIn: "en" });
      await start(s);
      expect(t.calls.read).toEqual(["Do you install in Arabian Ranches?"]);
      expect(s.last().message).toEqual({
        template: STAFF_TEMPLATE,
        language: "en",
        params: ["smarthaus.ae/pricing", "Do you install in Arabian Ranches?"],
      });
    });

    it("relays Arabic typed in Latin letters on the English site with its translation", async () => {
      const s = setup();
      translating(s, { english: "How much is it?", replyIn: "ar" });
      await start(s, "kam alsi3r?");
      expect(s.last().message).toMatchObject({ template: STAFF_TRANSLATED_TEMPLATE });
      expect(params(s)).toEqual(["smarthaus.ae/pricing", "kam alsi3r?", "How much is it?"]);
    });

    it("relays Arabic sent on WhatsApp the same way, under that lead", async () => {
      const s = setup();
      translating(s);
      await receive(s.chat, visitorSays(AR, "971555555555"));
      expect(s.last().message).toMatchObject({ template: STAFF_TRANSLATED_TEMPLATE });
      const [lead, original, english] = params(s);
      expect(lead).toMatch(/^#[0-9A-F]{4} · on WhatsApp, \+971555555555$/);
      expect([original, english]).toEqual([AR, EN]);
    });

    it("clips both template values to 400 characters, so Meta takes a long message", async () => {
      const s = setup();
      translating(s, { english: "e".repeat(800), replyIn: "ar" });
      await startIn(s, fromArabicSite("ع".repeat(800)));
      const [, original, english] = params(s);
      for (const value of [original!, english!]) {
        expect(value).toHaveLength(400);
        expect(value.endsWith("…")).toBe(true);
      }
    });

    it("leaves a value of exactly 400 characters whole, an emoji counting as one, and cuts one of 401", async () => {
      const s = setup();
      translating(s, { english: "e".repeat(401), replyIn: "ar" });
      const original = `${"ع".repeat(390)}${"🙏".repeat(10)}`;
      await startIn(s, fromArabicSite(original));
      const [, sentOriginal, sentEnglish] = params(s);
      expect(sentOriginal).toBe(original);
      expect(sentEnglish).toBe(`${"e".repeat(399)}…`);
    });

    it("never cuts an emoji in half where it clips", async () => {
      const s = setup();
      translating(s);
      await startIn(s, fromArabicSite(`${"ع".repeat(398)}🙏🙏🙏`));
      expect(params(s)[1]).toBe(`${"ع".repeat(398)}🙏…`);
    });

    it("keeps text inside the window whole, however long", async () => {
      const s = setup();
      const t = translating(s);
      const { id } = await startIn(s, fromArabicSite(AR));
      await receive(s.chat, staffSays("Hi"));
      t.reads({ english: "e".repeat(800), replyIn: "ar" });
      await post(s.chat, fromArabicSite("ع".repeat(800), id));
      expect((s.last().message as { text: string }).text).toContain("ع".repeat(800));
      expect((s.last().message as { text: string }).text).toContain("e".repeat(800));
    });
  });

  describe("when the reading fails", () => {
    it("relays Arabic script as typed, saying the translation failed", async () => {
      const s = setup();
      translating(s, null);
      await startIn(s, fromArabicSite(AR));
      expect(s.last().message).toEqual({
        template: STAFF_TEMPLATE,
        language: "en",
        params: ["smarthaus.ae/ar · Arabic, translation failed", AR],
      });
    });

    it("still answers that visitor in Arabic, going by the script", async () => {
      const s = setup();
      const t = translating(s, null);
      await startIn(s, fromArabicSite(AR));
      await receive(s.chat, staffSays("Yes."));
      expect(t.calls.toArabic).toEqual(["Yes."]);
    });

    it("relays English and Latin-letter text exactly as today, and answers in English", async () => {
      const s = setup();
      const t = translating(s, null);
      const { id } = await start(s, "kam alsi3r?");
      expect(params(s)).toEqual(["smarthaus.ae/pricing", "kam alsi3r?"]);
      await receive(s.chat, staffSays("Hi"));
      expect(t.calls.toArabic).toEqual([]);
      expect((await read(s.chat, id))?.messages.at(-1)).not.toHaveProperty("translated");
    });

    it("says the translation failed on a WhatsApp message in Arabic script as well", async () => {
      const s = setup();
      translating(s, null);
      await receive(s.chat, visitorSays(AR, "971555555555"));
      const [lead, text] = params(s);
      expect(lead).toMatch(
        /^#[0-9A-F]{4} · on WhatsApp, \+971555555555 · Arabic, translation failed$/,
      );
      expect(text).toBe(AR);
    });
  });

  describe("to the visitor", () => {
    it("stores a reply to an Arabic chat in Arabic, marked as translated", async () => {
      const s = setup();
      const t = translating(s);
      const { id } = await startIn(s, fromArabicSite(AR));
      await receive(s.chat, staffSays("Yes, we install there."));
      expect(t.calls.toArabic).toEqual(["Yes, we install there."]);
      expect((await read(s.chat, id))?.messages.at(-1)).toMatchObject({
        from: "staff",
        text: "[ar] Yes, we install there.",
        translated: true,
      });
    });

    it("sends the Arabic, with the label under it, to their WhatsApp inside their window", async () => {
      const s = setup();
      translating(s);
      await receive(s.chat, visitorSays(AR, "971555555555"));
      await receive(s.chat, staffSays("Hi! How can we help?"));
      expect(s.last()).toMatchObject({
        to: "971555555555",
        message: { text: `[ar] Hi! How can we help?\n\n${LABEL}` },
      });
    });

    it("emails the Arabic with the label, in an Arabic email, to an Arabic speaker from the English site", async () => {
      const s = setup();
      translating(s);
      const { id } = await startIn(s, { text: AR, page: "/", locale: "en" });
      await replyByEmail(s.chat, id, "amal@example.com");
      await receive(s.chat, staffSays("Yes."));
      expect(s.mailed[0]?.subject).toBe("ردّ سارة من Smarthaus على سؤالك");
      expect(s.mailed[0]?.text).toContain(`[ar] Yes.\n\n${LABEL}`);
    });

    it("answers in English once the visitor switches to English", async () => {
      const s = setup();
      const t = translating(s);
      const { id } = await startIn(s, fromArabicSite(AR));
      t.reads({ english: null, replyIn: "en" });
      await post(s.chat, fromArabicSite("Actually, English is fine.", id));
      await receive(s.chat, staffSays("Sure."));
      expect(t.calls.toArabic).toEqual([]);
      expect((await read(s.chat, id))?.messages.at(-1)).toEqual(
        expect.objectContaining({ text: "Sure." }),
      );
    });

    it("keeps answering in Arabic after a message with no language of its own, such as a phone number", async () => {
      const s = setup();
      const t = translating(s);
      const { id } = await startIn(s, fromArabicSite(AR));
      t.reads({ english: null, replyIn: null });
      await post(s.chat, fromArabicSite("0501234567", id));
      await receive(s.chat, staffSays("Thanks, we will call you."));
      expect(t.calls.toArabic).toEqual(["Thanks, we will call you."]);
    });

    it("keeps answering in Arabic when the reading of a later Latin-letter message fails", async () => {
      const s = setup();
      const t = translating(s);
      const { id } = await startIn(s, fromArabicSite(AR));
      t.reads(null);
      await post(s.chat, fromArabicSite("ok", id));
      await receive(s.chat, staffSays("Great."));
      expect(t.calls.toArabic).toEqual(["Great."]);
    });

    it("sends the English reply, unmarked, when its translation fails", async () => {
      const s = setup();
      const t = translating(s);
      t.arabicFails();
      const { id } = await startIn(s, fromArabicSite(AR));
      await receive(s.chat, staffSays("Yes."));
      const reply = (await read(s.chat, id))?.messages.at(-1);
      expect(reply).toMatchObject({ from: "staff", text: "Yes." });
      expect(reply).not.toHaveProperty("translated");
    });

    it("never translates an English speaker's reply", async () => {
      const s = setup();
      const t = translating(s, { english: null, replyIn: "en" });
      const { id } = await start(s);
      await receive(s.chat, staffSays("Yes, we do."));
      expect(t.calls.toArabic).toEqual([]);
      expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Yes, we do.");
    });
  });

  describe("without a translator (no key)", () => {
    it("relays Arabic untranslated, exactly as today", async () => {
      const s = setup();
      await startIn(s, fromArabicSite(AR));
      expect(s.last().message).toEqual({
        template: STAFF_TEMPLATE,
        language: "en",
        params: ["smarthaus.ae/ar", AR],
      });
    });

    it("stores the English reply as written", async () => {
      const s = setup();
      const { id } = await startIn(s, fromArabicSite(AR));
      await receive(s.chat, staffSays("Yes."));
      const reply = (await read(s.chat, id))?.messages.at(-1);
      expect(reply).toEqual(expect.objectContaining({ from: "staff", text: "Yes." }));
      expect(reply).not.toHaveProperty("translated");
    });
  });
});

describe("chatFromEnv", () => {
  const complete = {
    WHATSAPP_TOKEN: "token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_APP_SECRET: "secret",
    CHAT_STAFF_NUMBER: STAFF,
    CHAT_ALIAS: "Sara",
  } as unknown as NodeJS.ProcessEnv;

  it("is set up with everything present", () => {
    const chat = chatFromEnv(complete);
    expect(chat).toMatchObject({
      staff: STAFF,
      appSecret: "secret",
      alias: { en: "Sara", ar: "Sara" },
    });
  });

  it.each([
    "WHATSAPP_TOKEN",
    "WHATSAPP_PHONE_NUMBER_ID",
    "WHATSAPP_APP_SECRET",
    "CHAT_STAFF_NUMBER",
    "CHAT_ALIAS",
  ])("is off without %s, so the site shows the WhatsApp link", (name) => {
    expect(chatFromEnv({ ...complete, [name]: "" })).toBeNull();
  });

  it("translates only with an Anthropic key, which sends every chat message to Anthropic", () => {
    expect(chatFromEnv(complete)).not.toHaveProperty("translator");
    expect(chatFromEnv({ ...complete, ANTHROPIC_API_KEY: "sk-test" })?.translator).toEqual({
      read: expect.any(Function),
      toArabic: expect.any(Function),
    });
  });

  it("takes the Arabic alias when there is one", () => {
    expect(chatFromEnv({ ...complete, CHAT_ALIAS_AR: "سارة" })?.alias).toEqual({
      en: "Sara",
      ar: "سارة",
    });
  });

  it("falls back to the English alias when the Arabic one is set but empty", () => {
    expect(chatFromEnv({ ...complete, CHAT_ALIAS_AR: "" })?.alias).toEqual({
      en: "Sara",
      ar: "Sara",
    });
  });

  it("is off on a deployment without Upstash, where chats would split across instances", () => {
    expect(chatFromEnv({ ...complete, DEPLOY_ENV: "production" })).toBeNull();
  });

  it("is off on a deployment with Upstash's address but not its token", () => {
    expect(
      chatFromEnv({ ...complete, DEPLOY_ENV: "production", KV_REST_API_URL: "https://kv.example" }),
    ).toBeNull();
  });

  it("shares one in-process store between calls, as two route files would", async () => {
    const a = chatFromEnv(complete)!;
    const b = chatFromEnv(complete)!;
    await a.redis([["SET", "probe", "1"]]);
    expect(await b.redis([["GET", "probe"]])).toEqual(["1"]);
  });

  it("uses Upstash when its address and token are set, on a deployment too", async () => {
    const fetched = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(Response.json([{ result: "OK" }]));
    const chat = chatFromEnv({
      ...complete,
      DEPLOY_ENV: "production",
      KV_REST_API_URL: "https://kv.example",
      KV_REST_API_TOKEN: "kv-token",
    })!;
    await chat.redis([["SET", "k", "v"]]);
    expect(fetched).toHaveBeenCalledWith("https://kv.example/pipeline", expect.anything());
    fetched.mockRestore();
  });

  describe("email replies", () => {
    const mailing = {
      ...complete,
      RESEND_API_KEY: "re_key",
      LEAD_FROM_EMAIL: "hello@send.smarthaus.ae",
      LEAD_EMAIL: "leads@smarthaus.ae",
    } as unknown as NodeJS.ProcessEnv;

    beforeEach(() => {
      resendSend.mockReset().mockResolvedValue({ data: { id: "e1" }, error: null });
    });

    it.each(["RESEND_API_KEY", "LEAD_FROM_EMAIL"])(
      "are off without %s, and the chat is still on",
      (name) => {
        const chat = chatFromEnv({ ...mailing, [name]: "" });
        expect(chat).not.toBeNull();
        expect(chat?.mail).toBeUndefined();
      },
    );

    it("go through Resend, from the forms' address, answered to the leads inbox", async () => {
      await chatFromEnv(mailing)!.mail!("amal@example.com", "Subject", "Body");
      expect(Resend).toHaveBeenCalledWith("re_key");
      expect(resendSend).toHaveBeenCalledWith({
        from: "Smarthaus <hello@send.smarthaus.ae>",
        to: "amal@example.com",
        subject: "Subject",
        text: "Body",
        replyTo: "leads@smarthaus.ae",
      });
    });

    it("set no reply address when there is no leads inbox", async () => {
      await chatFromEnv({ ...mailing, LEAD_EMAIL: "" })!.mail!("amal@example.com", "S", "B");
      expect(resendSend.mock.calls[0]![0]).not.toHaveProperty("replyTo");
    });

    it("throw what Resend refuses, which it answers rather than throws", async () => {
      resendSend.mockResolvedValue({
        data: null,
        error: { name: "validation_error", message: "Invalid `to` field." },
      });
      await expect(chatFromEnv(mailing)!.mail!("x", "S", "B")).rejects.toThrow(
        "validation_error: Invalid `to` field.",
      );
    });
  });
});
